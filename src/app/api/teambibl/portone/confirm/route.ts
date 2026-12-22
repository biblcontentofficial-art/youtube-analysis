/**
 * 팀비블 멤버십 포트원 카드 등록(빌링키) → 첫 달 즉시 결제 → 멤버십 시작
 * POST /api/teambibl/portone/confirm  { billingKey, customerName?, customerPhone? }
 *
 * 금액은 서버 상수(490,000원)만 쓴다. 화면이 보낸 금액·상품은 받지 않는다.
 * 이미 멤버십을 쓰는 중이거나 앞선 결제가 아직 반영되지 않았으면(pending) 청구하지 않는다.
 * 결제 ID 는 빌링키로 만든다(portoneFirstPaymentId): 같은 등록으로 두 번 들어와도(연타·다시 보냄) 포트원이 한 번만 청구한다.
 * 결제 화면은 토스페이먼츠가 기본이고, 이 경로는 토스 키가 없을 때나 ?cardpg= 로 연 시험용이다.
 * 사이트 요금제(subscriptions · profiles.plan)는 건드리지 않는다.
 */
import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@/lib/auth";
import { insertPayment } from "@/lib/db";
import { sendBillingAlert } from "@/lib/billingAlert";
import { TEAMBIBL_MONTHLY_AMOUNT, TEAMBIBL_PLAN } from "@/lib/teambibl";
import {
  activateAfterFirstCharge,
  chargePortone,
  hasSuccessfulPayment,
  loadCheckoutState,
  portoneFirstPaymentId,
  withCheckoutLock,
} from "@/lib/teambiblBilling";
import { sendTeambiblKakao, sendTeambiblWelcome } from "@/lib/teambiblWelcome";

export const dynamic = "force-dynamic";
// 청구 + 저장(실패하면 세 번까지 다시)이 한 번에 끝나야 한다
export const maxDuration = 60;

const DONE = "/payment/teambibl/done";

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ message: "로그인이 필요합니다" }, { status: 401 });

  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ message: "잘못된 요청" }, { status: 415 });
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ message: "잘못된 요청" }, { status: 400 });
  }
  const billingKey = str(body.billingKey, 300);
  if (!billingKey) return NextResponse.json({ message: "카드 등록 정보가 없습니다" }, { status: 400 });

  const paymentId = portoneFirstPaymentId(userId, billingKey);
  // 같은 등록을 다시 보낸 경우: 이미 결제됐으면 완료 화면으로
  if (await hasSuccessfulPayment(paymentId)) return NextResponse.json({ ok: true, saved: true, next: DONE });

  type Out = { status: number; body: Record<string, unknown> };
  const locked = await withCheckoutLock(userId, async (): Promise<Out> => {
    if (await hasSuccessfulPayment(paymentId)) return { status: 200, body: { ok: true, saved: true, next: DONE } };
    // 멤버십 표를 못 읽으면(SQL 미실행 등) 청구하지 않는다
    const state = await loadCheckoutState(userId);
    if (!state.ok) return { status: 503, body: { message: "지금은 결제를 받을 수 없습니다. 잠시 뒤 다시 시도해 주세요." } };
    if (state.blocked) {
      const message =
        state.blocked === "active"
          ? "이미 팀비블 멤버십을 이용하고 있습니다."
          : state.blocked === "canceled"
            ? "해지한 멤버십의 이용 기간이 남아 있습니다. 마이페이지에서 해지를 취소해 주세요."
            : "앞선 결제를 확인하고 있습니다. 다시 결제하지 말고 잠시 기다려 주세요.";
      return { status: 409, body: { message } };
    }

    const user = await currentUser().catch(() => null);
    const amount = TEAMBIBL_MONTHLY_AMOUNT;
    const charge = await chargePortone({
      billingKey,
      paymentId,
      amount,
      customer: {
        id: userId,
        name: str(body.customerName, 50) || user?.firstName || "고객",
        email: user?.email ?? "",
        phoneNumber: str(body.customerPhone, 20).replace(/[^0-9]/g, "") || undefined,
      },
    });

    if (!charge.ok) {
      console.error("[teambibl/portone] 첫 결제 실패:", charge.message);
      await insertPayment({ userId, plan: TEAMBIBL_PLAN, amount, orderId: paymentId, status: "failed", raw: charge.raw });
      if (charge.uncertain) {
        await sendBillingAlert("팀비블 첫 결제 응답을 받지 못했습니다 (청구 여부 확인 필요)", [
          `회원 ID: ${userId}`,
          `포트원 · ${amount.toLocaleString("ko-KR")}원 · 결제 ID ${paymentId}`,
          `오류: ${charge.message}`,
          "포트원 콘솔에서 이 결제 ID 가 결제됐는지 확인해 주세요. 결제됐다면 멤버십이 저장되지 않은 상태입니다.",
        ]);
        // 청구됐을 수 있으니 다시 결제하게 두지 않는다
        return { status: 202, body: { ok: false, next: "/payment/teambibl?error=uncertain" } };
      }
      return { status: 402, body: { message: "결제되지 않았습니다. 카드 한도와 유효기간을 확인하거나 다른 카드로 다시 시도해 주세요." } };
    }

    // 돈이 빠져나간 기록을 먼저 남긴다(멤버십 저장이 실패해도 결제 화면이 'pending' 으로 다시 청구를 막는다)
    await insertPayment({ userId, plan: TEAMBIBL_PLAN, amount, orderId: paymentId, paymentKey: charge.paymentKey, status: "success", raw: charge.raw });
    const saved = await activateAfterFirstCharge({
      userId,
      provider: "portone",
      billingKey,
      customerKey: null,
      amount,
      paidAt: new Date(),
      orderId: paymentId,
    });
    // 멤버십이 열렸으면 구매자에게 이용 안내 메일과 카카오톡(실패해도 결제 흐름은 그대로, 함께 보내 몇 초까지만 기다린다)
    if (saved) {
      await Promise.all([
        sendTeambiblWelcome({ userId, email: user?.email ?? "", orderId: paymentId }),
        sendTeambiblKakao({ userId, phone: str(body.customerPhone, 20), orderId: paymentId }),
      ]);
    }
    return { status: 200, body: { ok: true, saved, next: saved ? DONE : "/payment/teambibl?error=saved" } };
  });

  if (locked.busy) return NextResponse.json({ ok: false, next: "/payment/teambibl?error=busy" }, { status: 202 });
  return NextResponse.json(locked.value.body, { status: locked.value.status });
}
