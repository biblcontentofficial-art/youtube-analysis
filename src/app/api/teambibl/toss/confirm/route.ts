/**
 * 팀비블 멤버십 토스 카드 등록 완료 → 첫 달 즉시 결제 → 멤버십 시작
 * GET /api/teambibl/toss/confirm?authKey=...&customerKey=...  (토스가 카드 등록 화면 /api/toss/billing/page?plan=teambibl 에서 보낸다)
 *
 * 1. 로그인 회원과 customerKey 가 같은지, 이미 멤버십을 쓰는 중이 아닌지 확인(두 번 청구 방지)
 * 2. authKey → 빌링키
 * 3. 빌링키로 490,000원(서버 상수) 청구. 주문번호는 authKey 로 만들어 같은 등록으로 두 번 청구되지 않는다
 * 4. teambibl_memberships active(기간 한 달) + payments(plan 'teambibl') 기록
 * 사이트 요금제(subscriptions · profiles.plan)는 건드리지 않는다.
 */
import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@/lib/auth";
import { insertPayment } from "@/lib/db";
import { sendBillingAlert } from "@/lib/billingAlert";
import { TEAMBIBL_MONTHLY_AMOUNT, TEAMBIBL_PLAN, checkoutBlocked } from "@/lib/teambibl";
import {
  activateAfterFirstCharge,
  chargeToss,
  hasSuccessfulPayment,
  loadMembership,
  tossIssueBillingKey,
} from "@/lib/teambiblBilling";

export const dynamic = "force-dynamic";

function go(req: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, req.url));
}

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return go(req, `/sign-in?redirect_url=${encodeURIComponent("/payment/teambibl")}`);

  const authKey = req.nextUrl.searchParams.get("authKey");
  const customerKey = req.nextUrl.searchParams.get("customerKey");
  // 카드 등록 화면은 customerKey = 회원 ID(UUID 라 바뀌지 않음). 다르면 남의 등록이다
  if (!authKey || !customerKey || customerKey !== userId) return go(req, "/payment/teambibl?error=billing");

  const orderId = `teambibl_${userId}_${authKey.replace(/[^A-Za-z0-9]/g, "").slice(-16)}`;

  // 같은 주소를 새로 고쳐 다시 들어온 경우: 이미 결제·저장됐으면 완료 화면으로
  if (await hasSuccessfulPayment(orderId)) return go(req, "/payment/teambibl/done");

  // 멤버십 표를 못 읽으면(SQL 미실행 등) 청구하지 않는다
  const state = await loadMembership(userId);
  if (!state.ok) return go(req, "/payment/teambibl?error=unavailable");
  if (checkoutBlocked(state.row)) return go(req, "/payment/teambibl?error=already");

  const issued = await tossIssueBillingKey(authKey, customerKey).catch((e) => ({ ok: false as const, raw: { message: String(e) } }));
  if (!issued.ok) {
    console.error("[teambibl/toss] 빌링키 발급 실패:", issued.raw);
    return go(req, "/payment/teambibl?error=billing");
  }

  const user = await currentUser().catch(() => null);
  const amount = TEAMBIBL_MONTHLY_AMOUNT;
  const charge = await chargeToss({
    billingKey: issued.billingKey,
    customerKey,
    amount,
    orderId,
    customerEmail: user?.email ?? "",
    customerName: user?.firstName ?? "",
  });

  if (!charge.ok) {
    console.error("[teambibl/toss] 첫 결제 실패:", charge.message);
    await insertPayment({ userId, plan: TEAMBIBL_PLAN, amount, orderId, status: "failed", raw: charge.raw });
    if (charge.uncertain) {
      await sendBillingAlert("팀비블 첫 결제 응답을 받지 못했습니다 (청구 여부 확인 필요)", [
        `회원 ID: ${userId}`,
        `토스 · ${amount.toLocaleString("ko-KR")}원 · 주문번호 ${orderId}`,
        `오류: ${charge.message}`,
        "토스 상점 관리자에서 이 주문번호가 결제됐는지 확인해 주세요. 결제됐다면 멤버십이 저장되지 않은 상태입니다.",
      ]);
    }
    return go(req, "/payment/teambibl?error=payment");
  }

  const saved = await activateAfterFirstCharge({
    userId,
    provider: "toss",
    billingKey: issued.billingKey,
    customerKey,
    amount,
    paidAt: new Date(),
    orderId,
  });
  await insertPayment({ userId, plan: TEAMBIBL_PLAN, amount, orderId, paymentKey: charge.paymentKey, status: "success", raw: charge.raw });

  return go(req, saved ? "/payment/teambibl/done" : "/payment/teambibl?error=saved");
}
