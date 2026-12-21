/**
 * 토스페이먼츠 빌링 카드등록 페이지 (순수 HTML)
 * GET /api/toss/billing/page?plan=starter&customerKey=...&email=...&name=...
 *
 * React/Next.js 환경을 완전히 우회하여 토스 SDK를 직접 실행.
 * 공식 가이드 HTML 샘플과 동일한 구조.
 */

import { auth, currentUser } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";
import { TOSS_PLANS, TossPlanKey } from "@/lib/toss";
import { TEAMBIBL_MONTHLY_AMOUNT, TEAMBIBL_PLAN, TEAMBIBL_PRODUCT_NAME } from "@/lib/teambibl";

/** 화면에 그대로 넣는 글자(HTML 특수문자만 바꾼다) */
function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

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
  let noticeHtml = "";
  if (isTeambibl) {
    const user = await currentUser().catch(() => null);
    title = TEAMBIBL_PRODUCT_NAME;
    amount = TEAMBIBL_MONTHLY_AMOUNT;
    periodLabel = "매달 자동 결제 · 부가세 포함";
    periodSuffix = "/월";
    backHref = `${origin}/payment/teambibl`;
    backLabel = "팀비블 결제 안내로 돌아가기";
    successUrl = `${origin}/api/teambibl/toss/confirm`;
    failUrl = `${origin}/payment/teambibl?error=billing`;
    customerEmail = user?.email ?? "";
    customerName = user?.firstName ?? "";
    const won = TEAMBIBL_MONTHLY_AMOUNT.toLocaleString("ko-KR");
    noticeHtml = `<div class="notice" id="notice">
        <p><b>정기결제 안내</b></p>
        <p>카드를 등록하면 오늘 ${won}원이 결제되고, 그 뒤 한 달마다 같은 날 ${won}원이 자동 결제됩니다.</p>
        <p>해지는 마이페이지 &gt; 팀비블 멤버십에서 언제든 할 수 있고, 해지해도 이번 이용 기간이 끝날 때까지 이용합니다.</p>
        <p>환불 기준은 <a href="${origin}/refund#teambibl" target="_blank" rel="noopener">환불정책</a>에 있습니다.</p>
      </div>`;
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
  }

  const clientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY || "";

  // JS 인라인에 안전하게 삽입하기 위해 JSON.stringify 사용
  const safeClientKey = JSON.stringify(clientKey);
  const safeUserId = JSON.stringify(userId);
  const safeEmail = JSON.stringify(customerEmail);
  const safeName = JSON.stringify(customerName);
  const safeSuccessUrl = JSON.stringify(successUrl);
  const safeFailUrl = JSON.stringify(failUrl);

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>카드 등록 - ${escHtml(title)}</title>
  <script src="https://js.tosspayments.com/v2/standard"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { background: #000; color: #fff; font-family: "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 16px; }
    .card { background: #171717; border: 1px solid #262626; border-radius: 16px; padding: 32px 24px; max-width: 420px; width: 100%; color: #fff; }
    .plan { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; padding: 16px; background: #0a0a0a; border: 1px solid #262626; border-radius: 12px; }
    .plan-name { font-size: 14px; color: #c6c6c6; }
    .plan-price { font-size: 20px; font-weight: 700; color: #fff; }
    .plan-period { font-size: 12px; color: #949494; }
    .btn { width: 100%; padding: 16px; background: #fff; color: #000; border: none; border-radius: 8px; font-size: 16px; font-weight: 700; cursor: pointer; transition: background 0.15s; }
    .btn:hover { background: #e5e5e5; }
    .btn:active { background: #c6c6c6; }
    .btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .btn:focus-visible, .back:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    .error { background: transparent; border: 1px solid rgba(250, 85, 112, 0.55); border-radius: 12px; padding: 12px 16px; color: #fa5570; font-size: 14px; margin-bottom: 16px; display: none; }
    .info { font-size: 12px; color: #949494; text-align: center; margin-top: 12px; }
    .back { display: inline-flex; align-items: center; gap: 4px; min-height: 44px; color: #949494; font-size: 14px; text-decoration: none; margin-bottom: 16px; }
    .back:hover { color: #fff; }
    .notice { border: 1px solid #262626; border-radius: 12px; padding: 14px 16px; margin-bottom: 16px; font-size: 13px; line-height: 1.6; color: #c6c6c6; }
    .notice p + p { margin-top: 4px; }
    .notice b { color: #fff; }
    .notice a { color: #fff; text-decoration: underline; text-underline-offset: 2px; }
    .test { border: 1px solid rgba(255, 196, 0, 0.55); border-radius: 12px; padding: 10px 14px; margin-bottom: 16px; font-size: 13px; color: #ffc400; }
  </style>
</head>
<body>
  <div>
    <a class="back" href="${backHref}">&larr; ${backLabel}</a>
    <div class="card">
      ${isTeambibl && clientKey.startsWith("test_") ? '<div class="test">테스트 환경입니다. 실제로 결제되지 않습니다.</div>' : ""}
      <div class="plan">
        <div>
          <div class="plan-name">${escHtml(title)}</div>
          <div class="plan-period">${periodLabel}</div>
        </div>
        <div style="text-align:right">
          <div class="plan-price">₩${amount.toLocaleString()}</div>
          <div class="plan-period">${periodSuffix}</div>
        </div>
      </div>
      <div class="error" id="error"></div>
      ${noticeHtml}
      <button class="btn" id="pay-btn" onclick="requestBilling()">
        카드 등록 후 ₩${amount.toLocaleString()} 결제
      </button>
      <div class="info">SSL 보안 결제 · 토스페이먼츠 안심 결제</div>
    </div>
  </div>

  <script>
    // 토스페이먼츠 v2 SDK 초기화 (공식 가이드와 동일)
    var clientKey = ${safeClientKey};
    var customerKey = ${safeUserId};
    // customerKey 정규화: 영문/숫자/-_=.@ 만 허용 (Toss 규격)
    var safeCustomerKey = customerKey.trim().replace(/[^A-Za-z0-9\\-_=.@]/g, "_");
    if (safeCustomerKey.length < 2) safeCustomerKey = "user_" + safeCustomerKey;
    if (safeCustomerKey.length > 300) safeCustomerKey = safeCustomerKey.substring(0, 300);

    console.log("[Toss] Init", { clientKeyPrefix: clientKey.substring(0, 10), customerKey: safeCustomerKey });

    var tossPayments, payment;
    try {
      tossPayments = TossPayments(clientKey.trim());
      payment = tossPayments.payment({ customerKey: safeCustomerKey });
      console.log("[Toss] SDK 초기화 완료");
    } catch (initErr) {
      console.error("[Toss] SDK 초기화 실패:", initErr);
      document.getElementById("error").textContent = "결제 모듈 초기화 실패. 페이지를 새로고침해주세요. (" + (initErr.message || initErr) + ")";
      document.getElementById("error").style.display = "block";
    }

    function requestBilling() {
      var errorEl = document.getElementById("error");
      errorEl.style.display = "none";

      if (!payment) {
        errorEl.textContent = "결제 모듈이 준비되지 않았습니다. 페이지를 새로고침해주세요.";
        errorEl.style.display = "block";
        return;
      }

      console.log("[Toss] requestBillingAuth 호출");

      payment.requestBillingAuth({
        method: "CARD",
        successUrl: ${safeSuccessUrl},
        failUrl: ${safeFailUrl},
        customerEmail: ${safeEmail},
        customerName: ${safeName},
      }).catch(function(e) {
        console.error("[Toss] requestBillingAuth 에러 (전체):", e);
        console.error("[Toss] 에러 세부:", { code: e && e.code, message: e && e.message, name: e && e.name, stack: e && e.stack });

        var code = (e && e.code) || "UNKNOWN";
        var msg = (e && e.message) || "알 수 없는 에러가 발생했습니다.";

        if (code === "USER_CANCEL" || code === "PAY_PROCESS_CANCELED") return;

        // 사용자 친화적 메시지로 변환
        var friendly = msg;
        if (code === "UNKNOWN" || !e || !e.code) {
          friendly = "결제창을 열 수 없습니다. 아래 사항을 확인해주세요:\\n" +
                     "1) 브라우저 팝업 차단을 해제해주세요\\n" +
                     "2) 광고 차단 확장프로그램을 일시 중지해주세요\\n" +
                     "3) 다른 브라우저(Chrome 권장)에서 시도해주세요\\n" +
                     "4) 문제가 지속되면 bibl.content.official@gmail.com 으로 고객키와 함께 문의해주세요\\n\\n" +
                     "고객키: " + safeCustomerKey;
        } else if (code === "INVALID_CARD" || code === "NOT_SUPPORTED_CARD") {
          friendly = "지원하지 않는 카드입니다. 다른 카드를 사용해주세요.\\n(원본 메시지: " + msg + ")";
        }

        errorEl.textContent = "결제 오류 [" + code + "]: " + friendly;
        errorEl.style.display = "block";
        errorEl.style.whiteSpace = "pre-line";
      });
    }
  </script>
</body>
</html>`;

  return new NextResponse(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "Pragma": "no-cache",
      "Expires": "0",
    },
  });
}
