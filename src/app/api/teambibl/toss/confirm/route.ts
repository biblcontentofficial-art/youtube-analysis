/**
 * 팀비블 멤버십 토스 카드 등록 완료 → 첫 달 즉시 결제 → 멤버십 시작
 * GET /api/teambibl/toss/confirm?authKey=...&customerKey=...  (토스가 카드 등록 화면 /api/toss/billing/page?plan=teambibl 에서 보낸다)
 *
 * 1. 로그인 회원과 customerKey 가 같은지 확인. 로그인이 풀린 채 돌아왔으면 로그인 뒤 이 주소로 다시 와서 이어 간다
 * 2. 이미 멤버십을 쓰는 중이거나(active·canceled) 앞선 결제가 아직 멤버십에 반영되지 않았으면(pending) 청구하지 않는다
 * 3. 회원별 잠금(withCheckoutLock) 안에서 authKey → 빌링키 → 490,000원(서버 상수) 청구.
 *    주문번호는 authKey 로 만들어 같은 등록으로 두 번 청구되지 않는다(토스 멱등 키도 같은 값)
 * 4. 결제 기록(payments, plan 'teambibl')을 먼저 남기고 teambibl_memberships 를 active(기간 한 달)로
 * 5. 멤버십이 열리면 구매자에게 이용 안내 메일(src/lib/teambiblWelcome.ts)
 * 사이트 요금제(subscriptions · profiles.plan)는 건드리지 않는다.
 */
import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@/lib/auth";
import { insertPayment } from "@/lib/db";
import { sendBillingAlert } from "@/lib/billingAlert";
import { TEAMBIBL_MONTHLY_AMOUNT, TEAMBIBL_PLAN } from "@/lib/teambibl";
import {
  activateAfterFirstCharge,
  chargeToss,
  hasSuccessfulPayment,
  loadCheckoutState,
  tossIssueBillingKey,
  withCheckoutLock,
} from "@/lib/teambiblBilling";
import { takePhone } from "@/lib/teambiblContact";
import { sendTeambiblKakao, sendTeambiblWelcome } from "@/lib/teambiblWelcome";

export const dynamic = "force-dynamic";
// 빌링키 발급 + 청구 + 저장(실패하면 세 번까지 다시)이 한 번에 끝나야 한다. 기본 시간 제한에 걸려 중간에 끊기지 않게
export const maxDuration = 60;

const PAGE = "/payment/teambibl";

function go(req: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, req.url));
}

/** 토스 오류 코드(영문 대문자·숫자·밑줄)만 결제 화면에 넘긴다. 메시지 원문은 넘기지 않는다 */
function codeOf(raw: Record<string, unknown> | undefined): string {
  const c = raw && typeof raw.code === "string" ? raw.code : "";
  return /^[A-Z0-9_]{2,60}$/.test(c) ? `&code=${c}` : "";
}

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) {
    // 카드 앱 인증 뒤 다른 브라우저로 돌아오는 등 로그인이 없으면, 로그인한 뒤 이 주소로 돌아와 결제를 이어 간다.
    // customerKey 가 로그인한 회원과 다르면 아래에서 청구하지 않는다
    const back = `${req.nextUrl.pathname}${req.nextUrl.search}`;
    return go(req, `/sign-in?redirect_url=${encodeURIComponent(back.length <= 500 ? back : PAGE)}`);
  }

  const authKey = req.nextUrl.searchParams.get("authKey");
  const customerKey = req.nextUrl.searchParams.get("customerKey");
  if (!authKey || !customerKey) return go(req, `${PAGE}?error=billing`);
  // 카드 등록 화면은 customerKey = 회원 ID(UUID 라 바뀌지 않음). 다르면 다른 계정으로 등록한 카드다
  if (customerKey !== userId) return go(req, `${PAGE}?error=account`);

  const orderId = `teambibl_${userId}_${authKey.replace(/[^A-Za-z0-9]/g, "").slice(-16)}`;

  // 같은 주소를 새로 고쳐 다시 들어온 경우: 이미 결제됐으면 완료 화면으로
  if (await hasSuccessfulPayment(orderId)) return go(req, `${PAGE}/done`);

  const locked = await withCheckoutLock(userId, async (): Promise<string> => {
    // 잠금을 잡은 뒤에 확인한다(같은 회원의 다른 요청이 방금 결제를 끝냈을 수 있다)
    if (await hasSuccessfulPayment(orderId)) return `${PAGE}/done`;
    const state = await loadCheckoutState(userId);
    // 멤버십 표를 못 읽으면(SQL 미실행 등) 청구하지 않는다
    if (!state.ok) return `${PAGE}?error=unavailable`;
    if (state.blocked === "pending") return PAGE;
    if (state.blocked) return `${PAGE}?error=already`;

    const issued = await tossIssueBillingKey(authKey, customerKey).catch((e) => ({ ok: false as const, raw: { message: String(e) } }));
    if (!issued.ok) {
      console.error("[teambibl/toss] 빌링키 발급 실패:", issued.raw);
      return `${PAGE}?error=billing${codeOf(issued.raw)}`;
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
        // 청구됐을 수 있으니 다시 결제하게 두지 않는다
        return `${PAGE}?error=uncertain`;
      }
      return `${PAGE}?error=payment${codeOf(charge.raw)}`;
    }

    // 돈이 빠져나간 기록을 먼저 남긴다(멤버십 저장이 실패해도 결제 화면이 'pending' 으로 다시 청구를 막는다)
    await insertPayment({ userId, plan: TEAMBIBL_PLAN, amount, orderId, paymentKey: charge.paymentKey, status: "success", raw: charge.raw });
    const saved = await activateAfterFirstCharge({
      userId,
      provider: "toss",
      billingKey: issued.billingKey,
      customerKey,
      amount,
      paidAt: new Date(),
      orderId,
    });
    // 멤버십이 열렸으면 구매자에게 이용 안내 메일과 카카오톡(실패해도 결제 흐름은 그대로, 함께 보내 몇 초까지만 기다린다)
    const phone = await takePhone(userId);
    if (saved) {
      await Promise.all([
        sendTeambiblWelcome({ userId, email: user?.email ?? "", orderId }),
        sendTeambiblKakao({ userId, phone, orderId }),
      ]);
    }
    return saved ? `${PAGE}/done` : `${PAGE}?error=saved`;
  });

  if (locked.busy) return go(req, `${PAGE}?error=busy`);
  return go(req, locked.value);
}
