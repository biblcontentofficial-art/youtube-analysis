/**
 * /payment/teambibl 팀비블 멤버십 결제(월 490,000원 정기결제, 소유자 결정 2026-12-21).
 * 로그인 안 했으면 미들웨어가 /sign-in?redirect_url=/payment/teambibl 로 보내고, 로그인 뒤 여기로 돌아온다.
 * 이미 이용 중이거나 해지했지만 기간이 남았으면 결제 대신 마이페이지로 안내한다(두 번 청구 방지, 서버도 다시 막는다).
 * 사이트 요금제 결제(/payment?plan=)와 따로 돈다.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@/lib/auth";
import { buttonClass } from "@/components/ui/button";
import { WarningIcon } from "@/components/ui/icons";
import {
  TEAMBIBL_MONTHLY_AMOUNT,
  TEAMBIBL_PRODUCT_NAME,
  checkoutBlocked,
  firstPeriod,
  formatKoDay,
  monthlyDayLabel,
  won,
} from "@/lib/teambibl";
import { loadMembership } from "@/lib/teambiblBilling";
import TeambiblCheckout from "./_components/TeambiblCheckout";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "팀비블 멤버십 결제",
  robots: { index: false, follow: false },
};

const ERRORS: Record<string, string> = {
  billing: "카드 등록을 마치지 못했습니다. 다시 시도해 주세요.",
  payment: "결제가 되지 않았습니다. 카드 한도와 유효기간을 확인하고 다시 시도해 주세요.",
  already: "이미 팀비블 멤버십을 이용하고 있습니다.",
  unavailable: "지금은 결제를 받을 수 없습니다. 잠시 뒤 다시 시도해 주세요.",
  saved: "결제는 됐는데 멤버십을 여는 데 시간이 걸리고 있습니다. 비블이 확인하고 바로 열어 드리니 다시 결제하지 말고 기다려 주세요.",
};

const CARD = "rounded-card border border-line bg-surface p-5 sm:p-6";

export default async function TeambiblPaymentPage({ searchParams }: { searchParams: { error?: string } }) {
  const { userId } = await auth();
  if (!userId) redirect(`/sign-in?redirect_url=${encodeURIComponent("/payment/teambibl")}`);

  const [user, state] = await Promise.all([currentUser(), loadMembership(userId)]);
  const membership = state.row;
  const blocked = checkoutBlocked(membership);
  const errorMsg = searchParams.error ? ERRORS[searchParams.error] ?? null : null;

  const now = new Date();
  const { periodEnd } = firstPeriod(now);

  return (
    <main className="flex min-h-[calc(100dvh-var(--nav-h))] flex-col items-center bg-canvas px-6 py-8 sm:justify-center sm:py-16">
      <div className="w-full max-w-[440px]">
        <Link
          href="/teambibl"
          className="mb-4 inline-flex h-11 items-center gap-1.5 text-body-sm text-fg-3 transition-colors hover:text-fg"
        >
          <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          팀비블 안내로 돌아가기
        </Link>

        {/* 주문 요약 */}
        <div className={`mb-4 ${CARD}`}>
          <div className="mb-3 flex items-center gap-2">
            <span className="text-caption font-semibold text-fg-2">{TEAMBIBL_PRODUCT_NAME}</span>
            <span className="inline-flex shrink-0 items-center rounded-md border border-line-strong px-1.5 py-0.5 text-micro text-fg-2">
              정기결제
            </span>
          </div>
          <p className="tnum mb-1 text-[30px] font-extrabold leading-tight tracking-[-0.02em] text-fg">
            월 {won(TEAMBIBL_MONTHLY_AMOUNT)}
          </p>
          <p className="text-body-sm text-fg-3">부가세 포함 · 매달 자동 결제 · 언제든 해지</p>
          <ul className="mt-4 space-y-1.5 border-t border-line pt-4 text-body-sm text-fg-2">
            <li>매주 1회 30분 1:1 컨설팅</li>
            <li>매월 오프라인 모임(수원)</li>
            <li>팀비블 VOD 강의실 (이용 기간 동안)</li>
            <li>유튜브 트렌드 서치·콘텐츠 스터디 전체 이용 (이용 기간 동안)</li>
          </ul>
        </div>

        {errorMsg && (
          <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-card border border-negative/55 px-4 py-3 text-body-sm text-fg-1">
            <WarningIcon size={16} className="mt-0.5 shrink-0 text-negative" />
            {errorMsg}
          </div>
        )}

        {!state.ok ? (
          <div className={CARD}>
            <h1 className="text-ui font-semibold text-fg">결제를 준비하고 있습니다</h1>
            <p className="mt-2 text-body-sm text-fg-3">
              지금은 멤버십 결제를 받을 수 없습니다. 잠시 뒤 다시 열어 주시고, 급하면 비블 카카오톡 채널로 문의해 주세요.
            </p>
          </div>
        ) : blocked === "active" ? (
          <div className={CARD}>
            <h1 className="text-ui font-semibold text-fg">이미 팀비블 멤버십을 이용하고 있습니다</h1>
            <p className="mt-2 text-body-sm text-fg-3">
              다음 결제일은 {formatKoDay(membership?.next_billing_at) || "마이페이지에서 확인할 수 있습니다"}입니다. 결제 정보와 해지는 마이페이지에서 볼 수 있습니다.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link href="/classroom/teambibl" className={buttonClass()}>
                강의실로 가기
              </Link>
              <Link href="/mypage" className={buttonClass({ variant: "secondary" })}>
                마이페이지
              </Link>
            </div>
          </div>
        ) : blocked === "canceled" ? (
          <div className={CARD}>
            <h1 className="text-ui font-semibold text-fg">해지한 멤버십의 이용 기간이 남아 있습니다</h1>
            <p className="mt-2 text-body-sm text-fg-3">
              {formatKoDay(membership?.current_period_end)}까지 이용할 수 있습니다. 계속 이용하려면 마이페이지에서 해지를 취소해 주세요. 그날 등록한 카드로 다음 결제가 이어집니다.
            </p>
            <div className="mt-5">
              <Link href="/mypage" className={buttonClass()}>
                마이페이지에서 해지 취소
              </Link>
            </div>
          </div>
        ) : (
          <div className={CARD}>
            <h1 className="mb-4 text-caption font-semibold text-fg-3">결제수단</h1>
            <TeambiblCheckout
              userId={userId}
              userEmail={user?.email ?? ""}
              userName={user?.firstName ?? ""}
              dayLabel={monthlyDayLabel(now)}
              firstPeriodEnd={formatKoDay(periodEnd)}
            />
          </div>
        )}

        <div className="mt-4 text-center">
          <p className="text-micro text-fg-3">
            결제 시{" "}
            <Link href="/terms#teambibl" className="text-fg-2 underline underline-offset-2 hover:text-fg" target="_blank">
              이용약관
            </Link>{" "}
            및{" "}
            <Link href="/privacy" className="text-fg-2 underline underline-offset-2 hover:text-fg" target="_blank">
              개인정보처리방침
            </Link>
            에 동의합니다.{" "}
            <Link href="/refund#teambibl" className="text-fg-2 underline underline-offset-2 hover:text-fg" target="_blank">
              환불정책
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
