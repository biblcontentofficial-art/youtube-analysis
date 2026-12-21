/**
 * 팀비블 멤버십 포트원 카드 등록(빌링키) → 첫 달 즉시 결제 → 멤버십 시작
 * POST /api/teambibl/portone/confirm  { billingKey, customerName?, customerPhone? }
 *
 * 금액은 서버 상수(490,000원)만 쓴다. 화면이 보낸 금액·상품은 받지 않는다.
 * 이미 멤버십을 쓰는 중이면 청구하지 않는다. 사이트 요금제(subscriptions · profiles.plan)는 건드리지 않는다.
 */
import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@/lib/auth";
import { insertPayment } from "@/lib/db";
import { sendBillingAlert } from "@/lib/billingAlert";
import {
  TEAMBIBL_MONTHLY_AMOUNT,
  TEAMBIBL_PLAN,
  TEAMBIBL_PORTONE_ORDER_PREFIX,
  checkoutBlocked,
} from "@/lib/teambibl";
import { activateAfterFirstCharge, chargePortone, loadMembership } from "@/lib/teambiblBilling";

export const dynamic = "force-dynamic";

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

  // 멤버십 표를 못 읽으면(SQL 미실행 등) 청구하지 않는다
  const state = await loadMembership(userId);
  if (!state.ok) return NextResponse.json({ message: "지금은 결제를 받을 수 없습니다. 잠시 뒤 다시 시도해 주세요." }, { status: 503 });
  const blocked = checkoutBlocked(state.row);
  if (blocked) {
    return NextResponse.json(
      { message: blocked === "active" ? "이미 팀비블 멤버십을 이용하고 있습니다" : "해지한 멤버십의 이용 기간이 남아 있습니다. 마이페이지에서 해지를 취소해 주세요" },
      { status: 409 },
    );
  }

  const user = await currentUser().catch(() => null);
  const amount = TEAMBIBL_MONTHLY_AMOUNT;
  const paymentId = `${TEAMBIBL_PORTONE_ORDER_PREFIX}${userId}_${Date.now()}`;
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
    }
    return NextResponse.json({ message: "결제에 실패했습니다. 카드 정보를 확인해 주세요." }, { status: 402 });
  }

  const saved = await activateAfterFirstCharge({
    userId,
    provider: "portone",
    billingKey,
    customerKey: null,
    amount,
    paidAt: new Date(),
    orderId: paymentId,
  });
  await insertPayment({ userId, plan: TEAMBIBL_PLAN, amount, orderId: paymentId, paymentKey: charge.paymentKey, status: "success", raw: charge.raw });

  return NextResponse.json({ ok: true, saved, next: saved ? "/payment/teambibl/done" : "/payment/teambibl?error=saved" });
}
