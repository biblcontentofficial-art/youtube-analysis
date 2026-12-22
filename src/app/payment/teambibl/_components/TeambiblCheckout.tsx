"use client";

/**
 * 팀비블 멤버십 결제 카드의 아래 두 구역(결제수단 · 정기결제 안내 + 동의 + 결제 버튼). 토스 결제위젯 톤(tossUi.ts).
 * - 토스페이먼츠(기본): 카드 등록 화면(/api/toss/billing/page?plan=teambibl)으로 간다. 금액·이름·돌아갈 주소는 서버가 정한다.
 *   토스 자동결제 상점은 국내 카드사 9곳(국민·하나·BC·신한·삼성·현대·롯데·농협·우리)이 모두 승인, 해외 카드는 받지 않는다(2026-12-21 상점관리자 확인).
 * - 포트원 카드: 토스 키가 없을 때, 또는 주소에 ?cardpg= 를 붙여 시험할 때만 보인다(토스가 국내 카드를 모두 받아 두 버튼이 같은 일을 했다).
 *   포트원 창에서 카드를 등록하고 빌링키만 서버(/api/teambibl/portone/confirm)로 보낸다. 서버가 490,000원을 청구한다
 *   (여기서 보내는 금액은 없다. displayAmount 는 포트원 창에 보여 주는 값).
 * 정기결제 고지(금액·결제일·해지·환불)는 결제 버튼 바로 위에 두고, 동의해야 버튼이 동작한다.
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { cx } from "@/components/ui/button";
import { CheckIcon, InfoIcon, WarningIcon } from "@/components/ui/icons";
import { copyUrl, detectInAppBrowser, openInChrome, type InAppInfo } from "@/lib/inAppBrowser";
import { TEAMBIBL_MONTHLY_AMOUNT, TEAMBIBL_ORDER_NAME, won } from "@/lib/teambibl";
import {
  TOSS_ALERT_ERROR,
  TOSS_ALERT_INFO,
  TOSS_BAND,
  TOSS_BTN,
  TOSS_H2,
  TOSS_INPUT,
  TOSS_LINK,
  TOSS_SECTION,
} from "./tossUi";

export type CheckoutMethod = "toss" | "card" | null;

interface Props {
  userId: string;
  userEmail: string;
  userName: string;
  /** 서버가 정한 결제수단(토스 키·포트원 설정·?cardpg=) */
  method: CheckoutMethod;
  /** 토스 테스트 키(test_)면 '테스트 환경' 표시 */
  isTest: boolean;
  /** '매달 21일' */
  dayLabel: string;
  /** 결제일이 29~31일이면 '그 달에 없으면 말일'을 붙인다 */
  dayMayShift: boolean;
  /** 지금 결제하면 첫 이용 기간이 끝나는 날(= 다음 결제일) '2027년 1월 21일' */
  firstPeriodEnd: string;
  /** 결제 뒤 카카오톡 이용 안내를 보낼 수 있으면 토스 결제에서도 휴대폰 번호를 받는다 */
  kakaoGuide: boolean;
}

function NoticeRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[4.5rem_1fr] gap-3">
      <dt className="text-toss-ink-3">{label}</dt>
      <dd className="text-toss-ink">{children}</dd>
    </div>
  );
}

/** 카카오톡·인스타그램 같은 앱 안 브라우저면 카드 앱 인증이 막힐 수 있어 바깥 브라우저로 여는 길을 알려 준다 */
function InAppHint() {
  const [info, setInfo] = useState<InAppInfo | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const d = detectInAppBrowser();
    if (d.isInApp) setInfo(d);
  }, []);
  if (!info) return null;
  const browser = info.isAndroid ? "Chrome" : "Safari";
  return (
    <div className={cx(TOSS_ALERT_INFO, "mt-4")}>
      <InfoIcon size={16} className="mt-1" />
      <div className="min-w-0 flex-1">
        <p>
          {info.appName} 안에서 열었습니다. 카드 앱 인증으로 넘어가지 않으면 {browser}에서 열어 결제해 주세요.
        </p>
        <button
          type="button"
          onClick={async () => {
            if (info.isAndroid) openInChrome(window.location.href);
            else setCopied(await copyUrl());
          }}
          className="mt-1 inline-flex min-h-11 items-center font-semibold text-toss-blue-active"
        >
          {info.isAndroid ? "Chrome으로 열기" : copied ? "주소를 복사했습니다. Safari 주소창에 붙여 넣어 주세요" : "주소 복사하기"}
        </button>
      </div>
    </div>
  );
}

export default function TeambiblCheckout({ userId, userEmail, userName, method, isTest, dayLabel, dayMayShift, firstPeriodEnd, kakaoGuide }: Props) {
  const consentId = useId();
  const [agreed, setAgreed] = useState(false);
  const [needAgree, setNeedAgree] = useState(false);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState(userName);
  const [phone, setPhone] = useState("");
  const [formError, setFormError] = useState("");
  const [payError, setPayError] = useState("");

  // 토스 화면으로 갔다가 뒤로 가기로 돌아오면(페이지가 그대로 복원되면) 누름 상태를 푼다
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLoading(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  const amount = won(TEAMBIBL_MONTHLY_AMOUNT);

  function requireAgree(): boolean {
    if (agreed) return true;
    setNeedAgree(true);
    document.getElementById(consentId)?.focus();
    return false;
  }

  async function goToss() {
    if (kakaoGuide) {
      if (!/^01[016789][0-9]{7,8}$/.test(phone.replace(/[^0-9]/g, ""))) {
        setFormError("이용 안내를 받을 휴대폰 번호를 넣어 주세요.");
        document.getElementById("tb-phone")?.focus();
        return;
      }
      setFormError("");
      setLoading(true);
      // 번호 보관이 안 되거나 늦어도 결제는 그대로 이어 간다(안내 메일은 따로 나간다)
      await fetch("/api/teambibl/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
        signal: AbortSignal.timeout(4000),
      }).catch(() => undefined);
    }
    setLoading(true);
    window.location.href = "/api/toss/billing/page?plan=teambibl";
  }

  async function payCard() {
    if (!name.trim() || !phone.trim()) {
      setFormError("이름과 휴대폰 번호를 넣어 주세요.");
      return;
    }
    setFormError("");
    setPayError("");
    setLoading(true);
    try {
      const storeId = process.env.NEXT_PUBLIC_PORTONE_STORE_ID;
      const cardPg = new URLSearchParams(window.location.search).get("cardpg");
      const channelKey =
        cardPg === "kcp"
          ? process.env.NEXT_PUBLIC_PORTONE_KCP_CHANNEL_KEY
          : cardPg === "danal"
            ? process.env.NEXT_PUBLIC_PORTONE_DANAL_CHANNEL_KEY
            : process.env.NEXT_PUBLIC_PORTONE_INICIS_CHANNEL_KEY;
      if (!storeId || !channelKey) {
        setPayError("카드 결제 설정이 아직 없습니다. 잠시 뒤 다시 시도해 주세요.");
        setLoading(false);
        return;
      }
      const { requestIssueBillingKey } = await import("@portone/browser-sdk/v2");
      const prefix = cardPg === "kcp" ? "kcp" : cardPg === "danal" ? "danal" : "ini";
      const res = await requestIssueBillingKey({
        storeId,
        channelKey,
        billingKeyMethod: "CARD",
        issueId: `tb_${prefix}_${userId.slice(-10)}_${Date.now().toString(36)}`,
        issueName: TEAMBIBL_ORDER_NAME,
        displayAmount: TEAMBIBL_MONTHLY_AMOUNT,
        currency: "KRW",
        customer: { customerId: userId, fullName: name.trim(), phoneNumber: phone.trim(), email: userEmail },
      } as Parameters<typeof requestIssueBillingKey>[0]);
      if (!res || "code" in res) {
        const err = res as { message?: string } | undefined;
        setPayError(err?.message ? `카드 등록을 마치지 못했습니다. (${err.message})` : "카드 등록을 마치지 못했습니다. 결제되지 않았습니다.");
        setLoading(false);
        return;
      }
      const billingKey = (res as { billingKey?: string }).billingKey;
      if (!billingKey) {
        setPayError("카드 등록 정보를 받지 못했습니다. 결제되지 않았으니 다시 시도해 주세요.");
        setLoading(false);
        return;
      }
      const confirm = await fetch("/api/teambibl/portone/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingKey, customerName: name.trim(), customerPhone: phone.trim() }),
      });
      const body = (await confirm.json().catch(() => ({}))) as { message?: string; next?: string };
      if (!confirm.ok) {
        setPayError(body.message || "결제되지 않았습니다. 다시 시도해 주세요.");
        setLoading(false);
        return;
      }
      // 성공·확인 중 모두 서버가 정한 화면으로(완료 화면 또는 결제 화면의 '확인 중')
      window.location.href = body.next || "/payment/teambibl/done";
    } catch (e) {
      console.error("[teambibl] 카드 결제 오류:", e);
      // 서버까지 갔는지 모르니 결제 화면을 다시 열어 상태를 확인하게 한다(결제됐으면 '확인 중'·이용 중으로 보인다)
      setPayError("결제 중 연결이 끊겼습니다. 이 화면을 새로 고쳐 결제 상태를 먼저 확인해 주세요.");
      setLoading(false);
    }
  }

  function onPay() {
    if (loading || !method || !requireAgree()) return;
    if (method === "toss") void goToss();
    else void payCard();
  }

  return (
    <>
      {/* 결제수단 */}
      <section aria-labelledby="tb-method" className={TOSS_SECTION}>
        <h2 id="tb-method" className={TOSS_H2}>
          결제수단
        </h2>
        {method ? (
          <div className="mt-4 flex items-center gap-3.5 rounded-2xl border-2 border-toss-blue px-4 py-4">
            <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-toss-blue text-toss-white">
              <CheckIcon size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-ui font-bold text-toss-ink">{method === "toss" ? "토스페이먼츠" : "신용·체크카드"}</span>
              <span className="mt-0.5 block text-caption text-toss-ink-3">
                {method === "toss" ? "국내 신용·체크카드 자동결제 · 해외 카드 제외" : "포트원 카드 자동결제"}
              </span>
            </span>
          </div>
        ) : (
          <p className={cx(TOSS_ALERT_INFO, "mt-4")}>
            <InfoIcon size={16} className="mt-1" />
            <span>지금은 결제를 받을 수 없습니다. 잠시 뒤 다시 열어 주세요.</span>
          </p>
        )}

        {(method === "card" || (method === "toss" && kakaoGuide)) && (
          <div className="mt-4 space-y-3">
            {method === "card" && (
              <div>
                <label htmlFor="tb-name" className="mb-1.5 block text-caption font-semibold text-toss-ink-2">
                  이름
                </label>
                <input id="tb-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={TOSS_INPUT} />
              </div>
            )}
            <div>
              <label htmlFor="tb-phone" className="mb-1.5 block text-caption font-semibold text-toss-ink-2">
                휴대폰 번호
              </label>
              <input
                id="tb-phone"
                type="tel"
                autoComplete="tel"
                inputMode="numeric"
                placeholder="01012345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-describedby={kakaoGuide ? "tb-phone-help" : undefined}
                className={TOSS_INPUT}
              />
              {kakaoGuide && (
                <p id="tb-phone-help" className="mt-1.5 text-caption text-toss-ink-3">
                  결제가 끝나면 이 번호로 강의실과 단톡방 이용 안내를 카카오톡으로 보냅니다.
                </p>
              )}
            </div>
            {formError && (
              <p role="alert" className="text-caption text-toss-red">
                {formError}
              </p>
            )}
          </div>
        )}

        {isTest && method === "toss" && (
          <p className="mt-3 inline-flex items-center rounded-lg bg-toss-bg px-2.5 py-1 text-caption font-semibold text-toss-ink-2">
            테스트 환경 · 실제로 결제되지 않습니다
          </p>
        )}
        <InAppHint />
      </section>

      <div aria-hidden="true" className={TOSS_BAND} />

      {/* 정기결제 고지: 결제 버튼 바로 위 */}
      <section aria-labelledby="tb-notice" className={TOSS_SECTION}>
        <h2 id="tb-notice" className={TOSS_H2}>
          정기결제 안내
        </h2>
        <dl className="mt-4 space-y-3 text-body-sm">
          <NoticeRow label="금액">
            <span className="tnum">월 {amount} (부가세 포함)</span>
          </NoticeRow>
          <NoticeRow label="결제일">
            오늘 첫 결제, 그 뒤 {dayLabel} 자동 결제
            {dayMayShift && " (그 달에 같은 날이 없으면 말일)"}
            <span className="tnum mt-0.5 block text-toss-ink-3">다음 결제 {firstPeriodEnd}</span>
          </NoticeRow>
          <NoticeRow label="해지">
            마이페이지 &gt; 팀비블 멤버십에서 언제든 할 수 있습니다. 해지하면 다음 결제부터 청구되지 않고, 이미 결제한 기간({firstPeriodEnd}까지)은 그대로
            이용합니다.
          </NoticeRow>
          <NoticeRow label="환불">
            결제 후 7일 안에 컨설팅과 VOD를 이용하지 않았으면 전액 환불합니다. 그 밖에는 진행한 1:1 컨설팅 회차만큼 빼고 돌려드립니다.{" "}
            <Link href="/refund#teambibl" target="_blank" className={TOSS_LINK}>
              환불정책 보기
            </Link>
          </NoticeRow>
        </dl>

        <label
          htmlFor={consentId}
          className="mt-5 flex min-h-14 cursor-pointer select-none items-center gap-3 rounded-2xl bg-toss-fill px-4 py-3"
        >
          <input
            id={consentId}
            type="checkbox"
            checked={agreed}
            onChange={(e) => {
              setAgreed(e.target.checked);
              if (e.target.checked) setNeedAgree(false);
            }}
            aria-describedby={needAgree ? `${consentId}-err` : undefined}
            className="toss-chk"
          />
          <span className="text-ui font-semibold text-toss-ink">
            위 내용을 확인했고, 매달 자동 결제에 동의합니다 <span className="font-medium text-toss-ink-3">(필수)</span>
          </span>
        </label>
        {needAgree && (
          <p id={`${consentId}-err`} role="alert" className="mt-2 px-1 text-caption text-toss-red">
            정기결제 안내에 동의해야 결제할 수 있습니다.
          </p>
        )}

        {payError && (
          <div role="alert" className={cx(TOSS_ALERT_ERROR, "mt-4")}>
            <WarningIcon size={16} className="mt-1" />
            <p className="whitespace-pre-line">{payError}</p>
          </div>
        )}

        <button
          type="button"
          onClick={onPay}
          aria-disabled={!method || loading || undefined}
          aria-busy={loading || undefined}
          className={cx(TOSS_BTN, "mt-5", (!agreed || !method) && "opacity-50", loading && "cursor-wait")}
        >
          {loading ? (
            <>
              <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-toss-white border-t-transparent" />
              {method === "toss" ? "토스페이먼츠로 이동 중" : "결제 중"}
            </>
          ) : (
            <span className="tnum">{amount} 결제하기</span>
          )}
        </button>
        {method === "toss" && (
          <p className="mt-3 text-center text-caption text-toss-ink-3">다음 화면에서 토스페이먼츠로 카드를 등록하면 바로 결제됩니다.</p>
        )}
      </section>
    </>
  );
}
