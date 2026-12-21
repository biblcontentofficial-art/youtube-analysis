"use client";

/**
 * 팀비블 멤버십 결제수단 고르기(정기결제 안내 + 동의 + 카드 등록 버튼).
 * - 토스: 사이트 요금제와 같은 카드 등록 화면(/api/toss/billing/page?plan=teambibl)으로 간다. 금액·이름은 서버가 정한다.
 * - 신용·체크카드(포트원): 포트원 창에서 카드를 등록하고 빌링키만 서버(/api/teambibl/portone/confirm)로 보낸다.
 *   서버가 490,000원을 청구한다(여기서 보내는 금액은 없다. displayAmount 는 포트원 창에 보여 주는 값).
 * 정기결제 고지(금액·주기·해지·환불)는 결제 버튼 바로 위에 두고, 동의해야 버튼이 동작한다.
 * 근거: DESIGN.md 6.5 버튼 · 6.9 입력 · 6.13 상태 메시지 (결제 화면 /payment 와 같은 틀)
 */
import { useId, useState } from "react";
import Link from "next/link";
import { buttonClass, cx } from "@/components/ui/button";
import { inputClass, Label } from "@/components/ui/field";
import { WarningIcon } from "@/components/ui/icons";
import { TEAMBIBL_MONTHLY_AMOUNT, TEAMBIBL_ORDER_NAME, won } from "@/lib/teambibl";

type Method = "toss" | "card";

interface Props {
  userId: string;
  userEmail: string;
  userName: string;
  /** '매달 21일' */
  dayLabel: string;
  /** 지금 결제하면 첫 이용 기간이 끝나는 날 '2027년 1월 21일' */
  firstPeriodEnd: string;
}

export default function TeambiblCheckout({ userId, userEmail, userName, dayLabel, firstPeriodEnd }: Props) {
  const consentId = useId();
  const [agreed, setAgreed] = useState(false);
  const [needAgree, setNeedAgree] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState<Method | null>(null);
  const [name, setName] = useState(userName);
  const [phone, setPhone] = useState("");
  const [formError, setFormError] = useState("");
  const [payError, setPayError] = useState("");

  const tossKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY ?? "";
  const tossEnabled = !!tossKey;
  const cardEnabled = !!process.env.NEXT_PUBLIC_PORTONE_STORE_ID;
  const isTest = tossKey.startsWith("test_");

  function requireAgree(): boolean {
    if (agreed) return true;
    setNeedAgree(true);
    document.getElementById(consentId)?.focus();
    return false;
  }

  function goToss() {
    if (loading || !tossEnabled || !requireAgree()) return;
    setLoading("toss");
    window.location.href = "/api/toss/billing/page?plan=teambibl";
  }

  async function payCard() {
    if (loading || !requireAgree()) return;
    if (!name.trim() || !phone.trim()) {
      setFormError("이름과 휴대폰 번호를 넣어 주세요.");
      return;
    }
    setFormError("");
    setPayError("");
    setLoading("card");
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
        setPayError("카드 결제 설정이 아직 없습니다. 토스페이먼츠로 결제해 주세요.");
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
        setPayError(err?.message || "카드 등록을 마치지 못했습니다.");
        return;
      }
      const billingKey = (res as { billingKey?: string }).billingKey;
      if (!billingKey) {
        setPayError("카드 등록 정보를 받지 못했습니다. 다시 시도해 주세요.");
        return;
      }
      const confirm = await fetch("/api/teambibl/portone/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ billingKey, customerName: name.trim(), customerPhone: phone.trim() }),
      });
      const body = (await confirm.json().catch(() => ({}))) as { message?: string; next?: string };
      if (!confirm.ok) {
        setPayError(body.message || "결제에 실패했습니다.");
        return;
      }
      window.location.href = body.next || "/payment/teambibl/done";
    } catch (e) {
      console.error("[teambibl] 카드 결제 오류:", e);
      setPayError("카드 결제 중 오류가 났습니다. 잠시 뒤 다시 시도해 주세요.");
    } finally {
      setLoading(null);
    }
  }

  const methodButton = (enabled: boolean, active: boolean) =>
    cx(
      "flex min-h-[68px] w-full items-center gap-3.5 rounded-control border px-4 py-3.5 text-left transition-colors duration-150",
      active
        ? "border-accent bg-surface-2"
        : enabled
          ? "border-line-strong bg-surface hover:border-line-hover hover:bg-surface-2"
          : "border-line bg-surface",
      loading ? "cursor-wait" : !enabled && "cursor-not-allowed",
    );

  return (
    <div>
      {isTest && (
        <p className="mb-4 flex items-center gap-2 rounded-card border border-caution/55 px-4 py-3 text-body-sm text-caution">
          <WarningIcon size={16} className="shrink-0" />
          테스트 환경입니다. 실제로 결제되지 않습니다.
        </p>
      )}

      {/* 정기결제 고지: 결제 버튼 바로 위 */}
      <section aria-labelledby="tb-notice-title" className="rounded-control border border-line bg-surface-2 p-4">
        <h2 id="tb-notice-title" className="text-ui font-semibold text-fg">
          정기결제 안내
        </h2>
        <dl className="mt-3 space-y-2 text-body-sm">
          <div className="flex gap-3">
            <dt className="w-14 shrink-0 text-fg-3">금액</dt>
            <dd className="tnum text-fg-1">월 {won(TEAMBIBL_MONTHLY_AMOUNT)} (부가세 포함)</dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-14 shrink-0 text-fg-3">결제일</dt>
            <dd className="text-fg-1">
              오늘 첫 결제, 그 뒤 {dayLabel} 자동 결제 (그 달에 같은 날이 없으면 말일)
            </dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-14 shrink-0 text-fg-3">해지</dt>
            <dd className="text-fg-1">
              마이페이지 &gt; 팀비블 멤버십에서 언제든 할 수 있습니다. 해지하면 다음 결제부터 청구되지 않고, 이번 이용 기간({firstPeriodEnd}까지)은 그대로 이용합니다.
            </dd>
          </div>
          <div className="flex gap-3">
            <dt className="w-14 shrink-0 text-fg-3">환불</dt>
            <dd className="text-fg-1">
              결제 후 7일 안에 컨설팅과 VOD를 이용하지 않았으면 전액 환불합니다. 그 밖에는 진행한 1:1 컨설팅 회차만큼 빼고 돌려드립니다.{" "}
              <Link href="/refund#teambibl" target="_blank" className="text-fg underline underline-offset-2 hover:text-fg-2">
                환불정책 보기
              </Link>
            </dd>
          </div>
        </dl>
        <label htmlFor={consentId} className="mt-4 flex min-h-11 cursor-pointer select-none items-center gap-3 border-t border-line pt-3">
          <input
            id={consentId}
            type="checkbox"
            checked={agreed}
            onChange={(e) => {
              setAgreed(e.target.checked);
              if (e.target.checked) setNeedAgree(false);
            }}
            aria-describedby={needAgree ? `${consentId}-err` : undefined}
            className="chk"
          />
          <span className="text-body-sm font-medium text-fg">위 내용을 확인했고, 매달 자동 결제에 동의합니다</span>
        </label>
        {needAgree && (
          <p id={`${consentId}-err`} role="alert" className="mt-1 text-micro text-negative">
            정기결제 안내에 동의해야 결제할 수 있습니다.
          </p>
        )}
      </section>

      {/* 결제수단 */}
      <div className="mt-4 space-y-2">
        <button
          type="button"
          onClick={goToss}
          aria-disabled={!tossEnabled || !!loading || undefined}
          className={methodButton(tossEnabled, false)}
        >
          <span className="min-w-0 flex-1">
            <span className={cx("block text-ui font-semibold", tossEnabled ? "text-fg" : "text-fg-3")}>토스페이먼츠로 카드 등록</span>
            <span className={cx("mt-0.5 block text-caption", tossEnabled ? "text-fg-3" : "text-fg-4")}>
              신용·체크카드 (우리카드 제외) · 등록하면 {won(TEAMBIBL_MONTHLY_AMOUNT)} 결제
            </span>
          </span>
          {loading === "toss" ? (
            <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-fg" />
          ) : !tossEnabled ? (
            <span className="inline-flex shrink-0 items-center rounded-md border border-line-strong px-1.5 py-0.5 text-micro text-fg-3">준비중</span>
          ) : (
            <svg aria-hidden="true" className="size-4 shrink-0 text-fg-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          )}
        </button>

        <div>
          <button
            type="button"
            onClick={() => {
              if (!cardEnabled || loading) return;
              setExpanded((v) => !v);
              setFormError("");
            }}
            aria-disabled={!cardEnabled || !!loading || undefined}
            aria-expanded={cardEnabled ? expanded : undefined}
            className={methodButton(cardEnabled, expanded)}
          >
            <span className="min-w-0 flex-1">
              <span className={cx("block text-ui font-semibold", cardEnabled ? "text-fg" : "text-fg-3")}>신용·체크카드</span>
              <span className={cx("mt-0.5 block text-caption", cardEnabled ? "text-fg-3" : "text-fg-4")}>정기결제 카드 등록</span>
            </span>
            {!cardEnabled ? (
              <span className="inline-flex shrink-0 items-center rounded-md border border-line-strong px-1.5 py-0.5 text-micro text-fg-3">준비중</span>
            ) : (
              <svg aria-hidden="true" className={cx("size-4 shrink-0 text-fg-3 transition-transform", expanded ? "-rotate-90" : "rotate-90")} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            )}
          </button>
          {cardEnabled && expanded && (
            <div className="mt-2 space-y-3 rounded-control border border-line bg-surface-2 p-4">
              <div>
                <Label htmlFor="tb-name">이름</Label>
                <input id="tb-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass({ inset: true })} />
              </div>
              <div>
                <Label htmlFor="tb-phone">휴대폰 번호</Label>
                <input
                  id="tb-phone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="numeric"
                  placeholder="01012345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={inputClass({ inset: true })}
                />
              </div>
              {formError && (
                <p role="alert" className="text-micro text-negative">
                  {formError}
                </p>
              )}
              <button
                type="button"
                onClick={payCard}
                aria-disabled={!!loading || undefined}
                aria-busy={loading === "card" || undefined}
                className={cx(buttonClass({ block: true }), loading && "opacity-40")}
              >
                {loading === "card" ? (
                  <>
                    <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-accent-ink border-t-transparent" />
                    처리 중...
                  </>
                ) : (
                  `카드 등록하고 ${won(TEAMBIBL_MONTHLY_AMOUNT)} 결제`
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {payError && (
        <div role="alert" className="mt-3 flex items-start gap-2.5 rounded-card border border-negative/55 px-4 py-3">
          <WarningIcon size={16} className="mt-0.5 text-negative" />
          <p className="whitespace-pre-line text-body-sm text-fg-1">{payError}</p>
        </div>
      )}
    </div>
  );
}
