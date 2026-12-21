/**
 * 토스페이먼츠 카드 등록 화면(/api/toss/billing/page)의 HTML. 라우트가 상품·금액·돌아갈 주소를 정해 넘기고, 여기서는 그리기만 한다
 * (로그인 없이 같은 화면을 확인할 수 있게 나눴다). 사이트 요금제와 팀비블 멤버십이 같이 쓴다.
 *
 * 화면(2026-12-21 소유자 '토스 UI 에 맞게'): 밝은 회색 바탕 위 흰 카드, 맨 위 상점 bibl lab, 금액, 오늘 결제·다음 결제 두 줄,
 * 파란 버튼 '카드 등록하고 N원 결제'. 휴대폰에서는 흰 화면 + 화면 아래 고정 버튼. 정기결제 고지와 동의는 앞 화면에서 받으므로
 * 여기서는 금액·결제일만 다시 보여 준다. 색은 globals.css 의 --color-toss-* 와 같은 값(이 화면은 사이트 CSS 를 읽지 않는다).
 * 토스 SDK 호출(customerKey 정규화·requestBillingAuth 인자)은 예전 그대로다. 버튼은 토스 창이 열려 있는 동안만 막는다.
 */

/** 화면에 그대로 넣는 글자(HTML 특수문자만 바꾼다) */
function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * <script> 안에 넣는 JS 값. JSON.stringify 는 '</script>' 를 그대로 두어, 주소창에서 온 값(사이트 요금제의 email·name)으로
 * 스크립트를 끊고 다른 코드를 넣을 수 있었다. <·>·& 와 줄 구분 문자를 \uXXXX 로 바꿔 막는다(값은 그대로 읽힌다).
 */
function jsonForScript(v: unknown): string {
  return JSON.stringify(v)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

const MERCHANT = "bibl lab";
/** 판매자(사이트 아래 사업자 정보와 같은 이름) */
const SELLER = "세모골프";

export interface TossBillingPageInput {
  /** 상품 이름(주문명) */
  title: string;
  amount: number;
  /** 금액 아래 한 줄 '부가세 포함 · 매달 자동 결제' */
  periodLabel: string;
  /** 금액 뒤 '/월'·'/년' */
  periodSuffix: string;
  /** 돌아가기 링크(HTML 속성에 그대로 넣는다, &amp; 로 적은 값) */
  backHref: string;
  backLabel: string;
  successUrl: string;
  failUrl: string;
  customerEmail: string;
  customerName: string;
  /** 토스 customerKey(회원 ID) */
  userId: string;
  clientKey: string;
  /** 금액 아래 회색 상자의 줄 [이름, 값] */
  rows: [string, string][];
}

export function renderTossBillingPage(o: TossBillingPageInput): string {
  const { title, amount, periodLabel, periodSuffix, backHref, backLabel, successUrl, failUrl, customerEmail, customerName, userId, clientKey, rows } = o;
  const wonOf = (n: number) => `${n.toLocaleString("ko-KR")}원`;
  const isTest = clientKey.startsWith("test_");
  const buttonLabel = `카드 등록하고 ${wonOf(amount)} 결제`;

  // JS 인라인에 안전하게 넣는다(jsonForScript: '</script>' 로 끊을 수 없게)
  const safeClientKey = jsonForScript(clientKey);
  const safeUserId = jsonForScript(userId);
  const safeEmail = jsonForScript(customerEmail);
  const safeName = jsonForScript(customerName);
  const safeSuccessUrl = jsonForScript(successUrl);
  const safeFailUrl = jsonForScript(failUrl);
  const safeButtonLabel = jsonForScript(buttonLabel);

  const rowsHtml = rows
    .map(([k, v]) => `<div class="row"><dt>${escHtml(k)}</dt><dd>${escHtml(v)}</dd></div>`)
    .join("");

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="robots" content="noindex, nofollow" />
  <meta name="theme-color" content="#f2f4f6" />
  <title>카드 등록 · ${escHtml(MERCHANT)}</title>
  <link rel="stylesheet" href="/fonts/pretendard/pretendardvariable-dynamic-subset.css" />
  <script src="https://js.tosspayments.com/v2/standard"></script>
  <style>
    :root { color-scheme: light; }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { background: #f2f4f6; }
    body {
      color: #191f28;
      font-family: "Pretendard Variable", Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", sans-serif;
      -webkit-font-smoothing: antialiased;
      word-break: keep-all;
      overflow-wrap: break-word;
      min-height: 100vh;
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 32px 16px 48px;
    }
    .wrap { width: 100%; max-width: 440px; }
    .back { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 4px; margin-bottom: 8px; color: #4e5968; font-size: 15px; font-weight: 500; text-decoration: none; border-radius: 8px; }
    .back:hover { color: #191f28; }
    .back svg { width: 18px; height: 18px; }
    .sheet { background: #fff; border-radius: 20px; overflow: hidden; }
    .head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 22px 24px 0; }
    .merchant { font-size: 15px; font-weight: 800; letter-spacing: -0.01em; color: #191f28; }
    .tag { font-size: 13px; font-weight: 600; color: #1b64da; background: #e8f3ff; border-radius: 6px; padding: 2px 8px; white-space: nowrap; }
    .body { padding: 24px 24px 8px; }
    .test { display: inline-block; margin-bottom: 16px; font-size: 13px; font-weight: 600; color: #4e5968; background: #f2f4f6; border-radius: 8px; padding: 4px 10px; }
    .product { font-size: 15px; font-weight: 600; color: #4e5968; line-height: 1.5; }
    .amount { margin-top: 4px; font-size: 30px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.25; font-variant-numeric: tabular-nums; }
    .amount small { margin-left: 2px; font-size: 17px; font-weight: 600; color: #6b7684; }
    .sub { margin-top: 4px; font-size: 14px; color: #6b7684; }
    .rows { margin-top: 24px; background: #f9fafb; border-radius: 16px; padding: 4px 18px; }
    .row { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding: 13px 0; font-size: 15px; }
    .row + .row { border-top: 1px solid #e5e8eb; }
    .row dt { flex-shrink: 0; color: #6b7684; }
    .row dd { text-align: right; font-weight: 600; color: #191f28; font-variant-numeric: tabular-nums; }
    .note { margin-top: 16px; font-size: 13px; line-height: 1.6; color: #6b7684; }
    .error { display: none; margin-top: 16px; padding: 12px 14px; border-radius: 12px; background: #ffeeee; color: #d22030; font-size: 14px; line-height: 1.6; white-space: pre-line; }
    .cta { padding: 16px 24px 24px; }
    .btn { display: flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 56px; border: 0; border-radius: 16px; background: #3182f6; color: #fff; font: inherit; font-size: 17px; font-weight: 600; cursor: pointer; transition: background-color 0.15s; font-variant-numeric: tabular-nums; }
    .btn:hover { background: #2272eb; }
    .btn:active { background: #1b64da; }
    .btn:disabled { opacity: 0.5; cursor: default; }
    .btn:disabled:hover { background: #3182f6; }
    .spin { display: none; width: 16px; height: 16px; border: 2px solid #fff; border-top-color: transparent; border-radius: 50%; animation: spin 0.8s linear infinite; }
    .btn[aria-busy="true"] .spin { display: inline-block; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .foot { margin-top: 16px; text-align: center; font-size: 13px; color: #6b7684; }
    .foot a { color: #4e5968; text-decoration: underline; text-underline-offset: 2px; }
    :focus-visible { outline: 2px solid #3182f6; outline-offset: 2px; }
    @media (max-width: 480px) {
      html, body { background: #fff; }
      body { justify-content: flex-start; align-items: stretch; padding: 4px 0 calc(96px + env(safe-area-inset-bottom)); }
      .wrap { max-width: none; }
      .back { margin: 0 12px 0; }
      .sheet { border-radius: 0; }
      .head { padding: 12px 20px 0; }
      .body { padding: 20px 20px 8px; }
      .cta { position: fixed; left: 0; right: 0; bottom: 0; padding: 12px 20px calc(12px + env(safe-area-inset-bottom)); background: #fff; box-shadow: 0 -1px 0 #f2f4f6; }
      .foot { padding: 0 20px; }
    }
    @media (prefers-reduced-motion: reduce) {
      * { transition: none !important; }
      .spin { animation-duration: 2s; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <a class="back" href="${backHref}">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 19l-7-7 7-7"/></svg>
      ${backLabel}
    </a>
    <main class="sheet">
      <div class="head">
        <span class="merchant">${escHtml(MERCHANT)}</span>
        <span class="tag">토스페이먼츠 카드 등록</span>
      </div>
      <div class="body">
        ${isTest ? '<p class="test">테스트 환경 · 실제로 결제되지 않습니다</p>' : ""}
        <h1 class="product">${escHtml(title)}</h1>
        <p class="amount">${amount.toLocaleString("ko-KR")}원<small>${periodSuffix}</small></p>
        <p class="sub">${escHtml(periodLabel)}</p>
        <dl class="rows">${rowsHtml}</dl>
        <p class="note">카드 등록 창은 토스페이먼츠가 띄우고, 등록이 끝나면 바로 결제됩니다. 국내 신용·체크카드를 쓸 수 있습니다(해외 카드 제외).</p>
        <div class="error" id="error" role="alert"></div>
      </div>
      <div class="cta">
        <button type="button" class="btn" id="pay-btn" aria-busy="false">
          <span class="spin" aria-hidden="true"></span>
          <span id="pay-label">${escHtml(buttonLabel)}</span>
        </button>
      </div>
    </main>
    <p class="foot">판매자 ${escHtml(SELLER)}(${escHtml(MERCHANT)}) · 결제 대행 토스페이먼츠</p>
  </div>

  <script>
    // 토스페이먼츠 v2 SDK 초기화 (공식 가이드와 동일)
    var clientKey = ${safeClientKey};
    var customerKey = ${safeUserId};
    var BUTTON_LABEL = ${safeButtonLabel};
    // customerKey 정규화: 영문/숫자/-_=.@ 만 허용 (Toss 규격)
    var safeCustomerKey = customerKey.trim().replace(/[^A-Za-z0-9\\-_=.@]/g, "_");
    if (safeCustomerKey.length < 2) safeCustomerKey = "user_" + safeCustomerKey;
    if (safeCustomerKey.length > 300) safeCustomerKey = safeCustomerKey.substring(0, 300);

    var errorEl = document.getElementById("error");
    var btn = document.getElementById("pay-btn");
    var labelEl = document.getElementById("pay-label");

    function showError(text) {
      errorEl.textContent = text;
      errorEl.style.display = "block";
    }
    // 토스 창이 열려 있는 동안 버튼을 막아 두 번 누르지 않게 한다
    function setBusy(busy) {
      btn.disabled = busy;
      btn.setAttribute("aria-busy", busy ? "true" : "false");
      labelEl.textContent = busy ? "카드 등록 창을 여는 중" : BUTTON_LABEL;
    }
    // 토스 화면에서 뒤로 가기로 돌아와 페이지가 그대로 복원되면 새로 불러온다(서버가 멤버십 상태를 다시 확인한다)
    window.addEventListener("pageshow", function (e) {
      if (e.persisted) window.location.reload();
    });

    var tossPayments, payment;
    try {
      tossPayments = TossPayments(clientKey.trim());
      payment = tossPayments.payment({ customerKey: safeCustomerKey });
    } catch (initErr) {
      console.error("[Toss] SDK 초기화 실패:", initErr);
      showError("결제 모듈을 불러오지 못했습니다. 새로 고침해 주시고, 계속 안 되면 광고 차단 확장 프로그램을 끄거나 다른 브라우저에서 열어 주세요.");
    }

    function requestBilling() {
      errorEl.style.display = "none";
      if (btn.disabled) return;

      if (!payment) {
        showError("결제 모듈이 준비되지 않았습니다. 새로 고침해 주세요.");
        return;
      }

      setBusy(true);
      payment.requestBillingAuth({
        method: "CARD",
        successUrl: ${safeSuccessUrl},
        failUrl: ${safeFailUrl},
        customerEmail: ${safeEmail},
        customerName: ${safeName},
      }).catch(function(e) {
        setBusy(false);
        console.error("[Toss] requestBillingAuth 에러:", { code: e && e.code, message: e && e.message });

        var code = (e && e.code) || "UNKNOWN";
        var msg = (e && e.message) || "";

        // 사용자가 창을 닫음: 결제되지 않았다는 것만 알린다
        if (code === "USER_CANCEL" || code === "PAY_PROCESS_CANCELED") {
          showError("카드 등록을 취소했습니다. 결제되지 않았습니다.");
          return;
        }

        var friendly;
        if (code === "UNKNOWN" || !e || !e.code) {
          friendly = "결제 창을 열지 못했습니다. 팝업 차단과 광고 차단 확장 프로그램을 끄거나 다른 브라우저(Chrome 권장)에서 다시 시도해 주세요.\\n" +
                     "계속 안 되면 bibl.content.official@gmail.com 으로 아래 문의 번호와 함께 알려 주세요.\\n" +
                     "문의 번호 " + safeCustomerKey;
        } else if (code === "INVALID_CARD" || code === "NOT_SUPPORTED_CARD") {
          friendly = "이 카드는 등록할 수 없습니다. 다른 국내 신용·체크카드로 시도해 주세요.";
        } else {
          friendly = "카드 등록을 마치지 못했습니다. 결제되지 않았으니 다시 시도해 주세요." + (msg ? "\\n(" + msg + ")" : "");
        }
        showError(friendly + "\\n오류 코드 " + code);
      });
    }

    btn.addEventListener("click", requestBilling);
  </script>
</body>
</html>`;

  return html;
}
