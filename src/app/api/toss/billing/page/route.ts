/**
 * 토스페이먼츠 빌링 카드등록 페이지 (순수 HTML)
 * GET /api/toss/billing/page?plan=starter&period=yearly&email=...&name=...   사이트 요금제
 * GET /api/toss/billing/page?plan=teambibl                                   팀비블 멤버십(월 490,000원)
 *
 * React/Next.js 환경을 완전히 우회하여 토스 SDK를 직접 실행(공식 가이드 HTML 샘플과 같은 구조).
 * 여기서는 상품·금액·돌아갈 주소(successUrl·failUrl)를 정하고, HTML 은 src/lib/tossBillingPage.ts 가 그린다
 * (2026-12-21 토스 결제 화면 톤으로 다시 그림. 결제 로직·주소·금액은 그대로).
 */

import { auth, currentUser } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { TOSS_PLANS, TossPlanKey } from "@/lib/toss";
import {
  TEAMBIBL_MONTHLY_AMOUNT,
  TEAMBIBL_PLAN,
  TEAMBIBL_PRODUCT_NAME,
  firstPeriod,
  formatKoDay,
  monthlyDayLabel,
} from "@/lib/teambibl";
import { loadCheckoutState } from "@/lib/teambiblBilling";
import { renderTossBillingPage } from "@/lib/tossBillingPage";

export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) {
    const back = `${req.nextUrl.pathname}${req.nextUrl.search}`;
    return NextResponse.redirect(new URL(`/sign-in?redirect_url=${encodeURIComponent(back)}`, req.url));
  }

  const origin = req.nextUrl.origin;
  const rawPlan = req.nextUrl.searchParams.get("plan");

  // 팀비블 멤버십(월 490,000원 정기결제)도 이 카드 등록 화면을 같이 쓴다. 금액·이름·돌아갈 주소만 다르다.
  // 금액은 서버 상수, 이름·이메일은 주소창이 아니라 로그인 정보에서 읽는다.
  const isTeambibl = rawPlan === TEAMBIBL_PLAN;
  const plan = rawPlan as TossPlanKey;
  if (!isTeambibl && (!plan || !TOSS_PLANS[plan])) {
    return NextResponse.redirect(new URL("/pricing", req.url));
  }

  // 팀비블: 이미 이용 중·해지 뒤 기간이 남음·앞선 결제 확인 중·표를 못 읽음이면 카드 등록 버튼을 보여 주지 않고
  // 결제 화면(상태 카드)으로 돌려보낸다(뒤로 가기·두 탭으로 다시 들어온 경우. 확인 API 도 다시 막는다)
  if (isTeambibl) {
    const state = await loadCheckoutState(userId);
    if (!state.ok || state.blocked) return NextResponse.redirect(new URL("/payment/teambibl", req.url));
  }

  const period = isTeambibl ? "monthly" : req.nextUrl.searchParams.get("period") === "monthly" ? "monthly" : "yearly";
  let title: string;
  let amount: number;
  let periodLabel: string;
  let periodSuffix: string;
  let backHref: string;
  let backLabel: string;
  let successUrl: string;
  let failUrl: string;
  let customerEmail: string;
  let customerName: string;
  let rows: [string, string][];
  const wonOf = (n: number) => `${n.toLocaleString("ko-KR")}원`;
  if (isTeambibl) {
    const user = await currentUser().catch(() => null);
    const now = new Date();
    title = TEAMBIBL_PRODUCT_NAME;
    amount = TEAMBIBL_MONTHLY_AMOUNT;
    periodLabel = "부가세 포함 · 매달 자동 결제";
    periodSuffix = "/월";
    backHref = `${origin}/payment/teambibl`;
    backLabel = "결제 안내로 돌아가기";
    successUrl = `${origin}/api/teambibl/toss/confirm`;
    failUrl = `${origin}/payment/teambibl?error=billing`;
    customerEmail = user?.email ?? "";
    customerName = user?.firstName ?? "";
    rows = [
      ["오늘 결제", wonOf(amount)],
      ["다음 결제", `${formatKoDay(firstPeriod(now).periodEnd)}부터 ${monthlyDayLabel(now)}`],
    ];
  } else {
    const planData = TOSS_PLANS[plan];
    title = `${planData.orderName} (${period === "yearly" ? "연간" : "월간"})`;
    amount = period === "yearly" ? planData.yearlyAmount : planData.monthlyAmount;
    periodLabel = period === "yearly" ? "연간 구독" : "월간 구독";
    periodSuffix = period === "yearly" ? "/년" : "/월";
    backHref = `${origin}/payment?plan=${plan}&amp;period=${period}`;
    backLabel = "결제수단 선택으로 돌아가기";
    successUrl = `${origin}/api/toss/billing/confirm?plan=${plan}&period=${period}`;
    failUrl = `${origin}/pricing?error=billing`;
    customerEmail = req.nextUrl.searchParams.get("email") || "";
    customerName = req.nextUrl.searchParams.get("name") || "";
    rows = [
      ["오늘 결제", wonOf(amount)],
      ["결제 주기", period === "yearly" ? "1년마다 자동 결제" : "매달 자동 결제"],
    ];
  }

  const html = renderTossBillingPage({
    title,
    amount,
    periodLabel,
    periodSuffix,
    backHref,
    backLabel,
    successUrl,
    failUrl,
    customerEmail,
    customerName,
    userId,
    clientKey: process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY || "",
    rows,
  });

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "Pragma": "no-cache",
      "Expires": "0",
    },
  });
}
