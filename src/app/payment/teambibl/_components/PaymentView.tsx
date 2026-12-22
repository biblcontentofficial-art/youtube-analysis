/**
 * 팀비블 결제 화면(/payment/teambibl)의 그림. page.tsx 가 로그인·멤버십 상태를 읽어 넘기고, 여기서는 그리기만 한다
 * (DB·로그인 없이 같은 화면을 확인할 수 있게 나눴다).
 *
 * 화면(2026-12-21 소유자 '토스페이먼츠 UI 살려서'): 사이트 헤더·검정 바탕은 그대로, 결제 부분만 토스 결제위젯처럼 흰 카드 한 장.
 *   주문 정보(상점 bibl lab · 상품 · 월 490,000원 · 포함 내용) → 결제수단(토스페이먼츠) → 정기결제 안내 + 동의 + 파란 결제 버튼.
 *   정기결제 안내는 여기서 한 번만 보이고, 다음 카드 등록 화면(/api/toss/billing/page)은 금액·결제일만 다시 보여 준다.
 * 새로 결제하면 안 되는 상태는 결제 대신 상태 카드: 이용 중 · 해지했지만 기간이 남음 · 앞선 결제 확인 중 · 준비 중.
 * ?error=saved·busy·uncertain(결제됐을 수 있음)도 결제 버튼을 숨기고 기다리게 한다.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { CheckIcon, InfoIcon, WarningIcon } from "@/components/ui/icons";
import { cx } from "@/components/ui/button";
import {
  TEAMBIBL_MONTHLY_AMOUNT,
  TEAMBIBL_PRODUCT_NAME,
  billingDayMayShift,
  firstPeriod,
  formatKoDay,
  monthlyDayLabel,
  won,
  type MembershipRow,
} from "@/lib/teambibl";
import { teambiblKakaoReady } from "@/lib/teambiblWelcome";
import TeambiblCheckout, { type CheckoutMethod } from "./TeambiblCheckout";
import {
  KAKAO_CHAT_URL,
  MERCHANT_NAME,
  SELLER_NAME,
  TOSS_ALERT_ERROR,
  TOSS_ALERT_INFO,
  TOSS_BAND,
  TOSS_BTN,
  TOSS_BTN_2,
  TOSS_LINK,
  TOSS_MERCHANT,
  TOSS_PANEL,
  TOSS_SECTION,
  TOSS_TAG,
} from "./tossUi";

const BENEFITS = [
  "매주 1회 30분 1:1 컨설팅",
  "매월 오프라인 모임(수원)",
  "팀비블 VOD 강의실 (이용 기간 동안)",
  "유튜브 트렌드 서치·콘텐츠 스터디 전체 이용 (이용 기간 동안)",
];

/** 토스가 실패 주소에 붙이는 '사용자가 창을 닫음' 코드 */
const CANCEL_CODES = new Set(["PAY_PROCESS_CANCELED", "USER_CANCEL"]);

type Notice = { tone: "error" | "info"; text: string; code?: string };

/** 카드 결제가 안 된 이유(토스 오류 코드 묶음). 원문 메시지는 주소창으로 받지 않는다 */
function paymentFailText(code: string): string {
  if (/EXCEED|REJECT_CARD_PAYMENT|REJECT_ACCOUNT_PAYMENT|NOT_ENOUGH/.test(code)) {
    return "카드 한도나 잔액이 부족해 결제되지 않았습니다. 다른 카드로 다시 시도해 주세요.";
  }
  if (/INVALID_CARD|INVALID_STOPPED|LOST|STOLEN|NOT_SUPPORTED|EXPIR/.test(code)) {
    return "이 카드로는 결제할 수 없습니다(정지·분실·유효기간 등). 다른 카드로 다시 시도해 주세요.";
  }
  if (code === "REJECT_CARD_COMPANY") return "카드사에서 결제를 거절했습니다. 카드사에 확인하거나 다른 카드로 다시 시도해 주세요.";
  return "결제되지 않았습니다. 카드 한도와 유효기간을 확인하고 다시 시도해 주세요.";
}

function noticeFor(error: string | undefined, rawCode: string | undefined): Notice | null {
  const code = rawCode && /^[A-Z0-9_]{2,60}$/.test(rawCode) ? rawCode : undefined;
  switch (error) {
    case "billing":
      if (code && CANCEL_CODES.has(code)) return { tone: "info", text: "카드 등록을 취소했습니다. 결제되지 않았습니다." };
      return { tone: "error", text: "카드 등록을 마치지 못했습니다. 결제되지 않았으니 다시 시도해 주세요.", code };
    case "payment":
      return { tone: "error", text: paymentFailText(code ?? ""), code };
    case "account":
      return {
        tone: "error",
        text: "카드를 등록한 계정과 지금 로그인한 계정이 달라 결제하지 않았습니다. 결제할 계정으로 로그인해 다시 시도해 주세요.",
      };
    case "unavailable":
      return { tone: "error", text: "잠시 결제를 받을 수 없었습니다. 결제되지 않았으니 다시 시도해 주세요." };
    case "already":
      return { tone: "info", text: "이미 팀비블 멤버십을 이용하고 있어 결제하지 않았습니다." };
    default:
      return null;
  }
}

/** 결제됐을 수 있어 결제 버튼을 숨기고 기다리게 하는 경우 */
const HOLD: Record<string, { title: string; body: string }> = {
  saved: {
    title: "결제는 됐고, 멤버십을 여는 중입니다",
    body: "결제는 정상으로 됐는데 멤버십 저장이 늦어지고 있습니다. 비블이 확인해 바로 열어 드리니 다시 결제하지 말고 기다려 주세요.",
  },
  busy: {
    title: "결제를 처리하고 있습니다",
    body: "같은 계정으로 진행 중인 결제가 있습니다. 잠시 뒤 마이페이지에서 멤버십을 확인해 주시고, 다시 결제하지 마세요.",
  },
  uncertain: {
    title: "결제 결과를 확인하고 있습니다",
    body: "카드사 응답이 늦어 결제가 됐는지 확인하지 못했습니다. 비블이 확인해 연락드리니 다시 결제하지 말고 기다려 주세요.",
  },
};

function StateCard({
  tone,
  tag,
  title,
  children,
  actions,
}: {
  tone: "ok" | "wait" | "error";
  tag: string;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  const icon =
    tone === "ok" ? (
      <span className="grid size-12 place-items-center rounded-full bg-toss-blue-soft text-toss-blue-active">
        <CheckIcon size={24} />
      </span>
    ) : tone === "error" ? (
      <span className="grid size-12 place-items-center rounded-full bg-toss-red-soft text-toss-red">
        <WarningIcon size={24} />
      </span>
    ) : (
      <span className="grid size-12 place-items-center rounded-full bg-toss-bg text-toss-ink-2">
        <InfoIcon size={24} />
      </span>
    );
  return (
    <div className={TOSS_PANEL}>
      <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-7 sm:pt-6">
        <span className={TOSS_MERCHANT}>{MERCHANT_NAME}</span>
        <span className={TOSS_TAG}>{tag}</span>
      </div>
      <section className="px-5 pb-6 pt-7 sm:px-7 sm:pb-7">
        {icon}
        <h1 className="mt-4 text-[22px] font-bold leading-snug tracking-[-0.02em] text-toss-ink">{title}</h1>
        <div className="mt-2 space-y-1.5 text-body-sm text-toss-ink-2">{children}</div>
        <div className="mt-7 grid gap-2">{actions}</div>
      </section>
    </div>
  );
}

/**
 * 결제수단: 토스페이먼츠가 기본(국내 카드사 9곳 모두 승인). 포트원은 토스 키가 없을 때, 또는 ?cardpg=(inicis·kcp·danal)로 시험할 때만.
 */
function pickMethod(cardpg: string | undefined): CheckoutMethod {
  const toss = !!process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY;
  const portone = !!process.env.NEXT_PUBLIC_PORTONE_STORE_ID;
  if (toss && !(cardpg && portone)) return "toss";
  return portone ? "card" : null;
}

export interface PaymentViewProps {
  /** 멤버십 표를 읽었는지(false 면 '준비 중') */
  stateOk: boolean;
  blocked: "active" | "canceled" | "pending" | null;
  membership: MembershipRow | null;
  error?: string;
  code?: string;
  cardpg?: string;
  userId: string;
  userEmail: string;
  userName: string;
  now: Date;
}

export default function PaymentView({
  stateOk,
  blocked,
  membership,
  error,
  code,
  cardpg,
  userId,
  userEmail,
  userName,
  now,
}: PaymentViewProps) {
  const hold = error && Object.prototype.hasOwnProperty.call(HOLD, error) ? HOLD[error] : undefined;
  const notice = noticeFor(error, code);
  const { periodEnd } = firstPeriod(now);

  let body: ReactNode;
  if (!stateOk) {
    body = (
      <StateCard
        tone="wait"
        tag="팀비블 멤버십"
        title="결제를 준비하고 있습니다"
        actions={
          <a href={KAKAO_CHAT_URL} target="_blank" rel="noopener noreferrer" className={TOSS_BTN_2}>
            카카오톡으로 문의하기
          </a>
        }
      >
        <p>지금은 멤버십 결제를 받을 수 없습니다. 잠시 뒤 다시 열어 주시고, 급하면 카카오톡 채널로 문의해 주세요.</p>
      </StateCard>
    );
  } else if (blocked === "active") {
    body = (
      <StateCard
        tone="ok"
        tag="이용 중"
        title="이미 팀비블 멤버십을 이용하고 있습니다"
        actions={
          <>
            <Link href="/classroom/teambibl" className={TOSS_BTN}>
              강의실로 가기
            </Link>
            <Link href="/mypage" className={TOSS_BTN_2}>
              마이페이지
            </Link>
          </>
        }
      >
        <p>
          {membership?.next_billing_at
            ? `다음 결제일은 ${formatKoDay(membership.next_billing_at)}입니다. `
            : ""}
          결제 정보와 해지는 마이페이지에서 볼 수 있습니다.
        </p>
      </StateCard>
    );
  } else if (blocked === "canceled") {
    body = (
      <StateCard
        tone="wait"
        tag="해지 예정"
        title="해지한 멤버십의 이용 기간이 남아 있습니다"
        actions={
          <Link href="/mypage" className={TOSS_BTN}>
            마이페이지에서 해지 취소
          </Link>
        }
      >
        <p>
          {formatKoDay(membership?.current_period_end)}까지 이용할 수 있습니다. 계속 이용하려면 마이페이지에서 해지를 취소해 주세요. 그러면
          등록한 카드로 그날 다음 결제가 이어집니다.
        </p>
      </StateCard>
    );
  } else if (blocked === "pending" || hold) {
    const h = hold ?? {
      title: "앞선 결제를 확인하고 있습니다",
      body: "최근 결제가 아직 멤버십에 반영되지 않았습니다. 비블이 확인해 바로 열어 드리니 다시 결제하지 말고 기다려 주세요.",
    };
    body = (
      <StateCard
        tone="wait"
        tag="확인 중"
        title={h.title}
        actions={
          <>
            <Link href="/mypage" className={TOSS_BTN}>
              마이페이지에서 확인
            </Link>
            <a href={KAKAO_CHAT_URL} target="_blank" rel="noopener noreferrer" className={TOSS_BTN_2}>
              카카오톡으로 문의하기
            </a>
          </>
        }
      >
        <p>{h.body}</p>
      </StateCard>
    );
  } else {
    const pastDue = membership?.status === "past_due";
    const method = pickMethod(cardpg);
    const isTest = (process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY ?? "").startsWith("test_");
    body = (
      <div className={TOSS_PANEL}>
        {notice && (
          <div className="px-5 pt-5 sm:px-7 sm:pt-6">
            <div role="alert" className={notice.tone === "error" ? TOSS_ALERT_ERROR : TOSS_ALERT_INFO}>
              {notice.tone === "error" ? <WarningIcon size={16} className="mt-1" /> : <InfoIcon size={16} className="mt-1" />}
              <p>
                {notice.text}
                {notice.code && <span className="mt-0.5 block text-caption opacity-80">오류 코드 {notice.code}</span>}
              </p>
            </div>
          </div>
        )}

        {/* 주문 정보 */}
        <section aria-labelledby="tb-product" className={TOSS_SECTION}>
          <div className="flex items-center justify-between gap-3">
            <span className={TOSS_MERCHANT}>{MERCHANT_NAME}</span>
            <span className={TOSS_TAG}>정기결제</span>
          </div>
          <h1 id="tb-product" className="mt-5 text-ui font-semibold text-toss-ink-2">
            {TEAMBIBL_PRODUCT_NAME}
          </h1>
          <p className="tnum mt-1 text-[30px] font-bold leading-tight tracking-[-0.02em] text-toss-ink">
            월 {won(TEAMBIBL_MONTHLY_AMOUNT)}
          </p>
          <p className="mt-1 text-body-sm text-toss-ink-3">부가세 포함 · 매달 자동 결제 · 언제든 해지</p>
          <ul className="mt-5 space-y-2 rounded-2xl bg-toss-fill px-4 py-4 text-body-sm text-toss-ink-2">
            {BENEFITS.map((b) => (
              <li key={b} className="flex items-start gap-2.5">
                <CheckIcon size={16} className="mt-1 text-toss-blue" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
          {pastDue && (
            <p className={cx(TOSS_ALERT_INFO, "mt-4")}>
              <InfoIcon size={16} className="mt-1" />
              <span>
                {formatKoDay(membership?.next_billing_at)} 자동 결제가 되지 않았습니다. 새 카드로 결제하면 오늘부터 한 달이 새로 시작되고, 이전
                카드로는 더 청구하지 않습니다.
              </span>
            </p>
          )}
        </section>

        <div aria-hidden="true" className={TOSS_BAND} />

        <TeambiblCheckout
          userId={userId}
          userEmail={userEmail}
          userName={userName}
          method={method}
          isTest={isTest}
          dayLabel={monthlyDayLabel(now)}
          dayMayShift={billingDayMayShift(now)}
          firstPeriodEnd={formatKoDay(periodEnd)}
          kakaoGuide={teambiblKakaoReady()}
        />

        <div className="border-t border-toss-line bg-toss-fill px-5 py-4 text-center text-caption text-toss-ink-3 sm:px-7">
          <p>
            판매자 {SELLER_NAME}({MERCHANT_NAME}) · 결제 대행 {method === "card" ? "포트원" : "토스페이먼츠"}
          </p>
          <p className="mt-1">
            결제 시{" "}
            <Link href="/terms#teambibl" className={TOSS_LINK} target="_blank">
              이용약관
            </Link>{" "}
            및{" "}
            <Link href="/privacy" className={TOSS_LINK} target="_blank">
              개인정보처리방침
            </Link>
            에 동의합니다.{" "}
            <Link href="/refund#teambibl" className={TOSS_LINK} target="_blank">
              환불정책
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <main className="toss-ui flex min-h-[calc(100dvh-var(--nav-h))] flex-col items-center bg-toss-bg px-4 py-6 sm:justify-center sm:px-6 sm:py-14">
      <div className="w-full max-w-[480px]">
        <Link
          href="/teambibl"
          className="mb-3 inline-flex h-11 items-center gap-1.5 text-body-sm text-toss-ink-3 transition-colors hover:text-toss-ink"
        >
          <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          팀비블 안내로 돌아가기
        </Link>
        {body}
      </div>
    </main>
  );
}
