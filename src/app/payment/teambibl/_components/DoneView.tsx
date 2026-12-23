/**
 * 팀비블 첫 결제 완료 화면(/payment/teambibl/done)의 그림. page.tsx 가 멤버십·마지막 결제를 읽어 넘긴다.
 * 결제 화면과 같은 토스 톤 흰 카드(tossUi.ts): 파란 체크 + 제목 + 시작 안내(단톡방·미팅·강의) + 결제 내역(금액·이용 기간·다음 결제) + 영수증 + 버튼 둘.
 * 시작 안내는 guide(단톡방 주소·참여 코드)가 있을 때만 그린다. 주소와 코드는 환경변수에서 오고 코드에는 없다(teambiblGuide.ts).
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { CheckIcon, ExternalLinkIcon, KakaoTalkIcon } from "@/components/ui/icons";
import { TEAMBIBL_MONTHLY_AMOUNT, TEAMBIBL_PRODUCT_NAME, formatKoDay, won, type MembershipRow } from "@/lib/teambibl";
import {
  GUIDE_CHAT_BUTTON,
  GUIDE_CHAT_RULES,
  GUIDE_CHAT_TITLE,
  GUIDE_CLASS_TEXT,
  GUIDE_CLASS_TITLE,
  GUIDE_MEETING_TEXT,
  GUIDE_MEETING_TITLE,
  type TeambiblGuide,
} from "@/lib/teambiblGuide";
import {
  MERCHANT_NAME,
  TOSS_BAND,
  TOSS_BTN,
  TOSS_BTN_2,
  TOSS_BTN_KAKAO,
  TOSS_H2,
  TOSS_LINK,
  TOSS_MERCHANT,
  TOSS_PANEL,
  TOSS_SECTION,
  TOSS_TAG,
} from "./tossUi";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <dt className="shrink-0 text-toss-ink-3">{label}</dt>
      <dd className="tnum text-right font-semibold text-toss-ink">{value}</dd>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="tnum mt-px grid size-6 shrink-0 place-items-center rounded-full bg-toss-blue-soft text-caption font-bold text-toss-blue-active">
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-ui font-semibold text-toss-ink">{title}</h3>
        {children}
      </div>
    </li>
  );
}

/** 결제 직후 할 일 세 가지. 단톡방이 먼저(컨설팅 일정도 거기서 잡는다) */
function StartGuide({ guide }: { guide: TeambiblGuide }) {
  return (
    <section aria-labelledby="teambibl-start" className={TOSS_SECTION}>
      <h2 id="teambibl-start" className={TOSS_H2}>
        이렇게 시작하세요
      </h2>
      <ol className="mt-5 space-y-6">
        <Step n={1} title={GUIDE_CHAT_TITLE}>
          {guide.chatCode && (
            <p className="mt-3 flex items-center justify-between gap-4 rounded-xl bg-toss-fill px-4 py-3 text-body-sm">
              <span className="text-toss-ink-3">참여 코드</span>
              <span className="tnum select-all text-[20px] font-bold tracking-[0.08em] text-toss-ink">{guide.chatCode}</span>
            </p>
          )}
          <a href={guide.chatUrl} target="_blank" rel="noopener noreferrer" className={`${TOSS_BTN_KAKAO} mt-2`}>
            <KakaoTalkIcon size={20} />
            {GUIDE_CHAT_BUTTON}
          </a>
          <ul className="mt-3 space-y-1.5 text-body-sm text-toss-ink-2">
            {GUIDE_CHAT_RULES.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Step>
        <Step n={2} title={GUIDE_MEETING_TITLE}>
          <p className="mt-1 text-body-sm text-toss-ink-2">{GUIDE_MEETING_TEXT}</p>
        </Step>
        <Step n={3} title={GUIDE_CLASS_TITLE}>
          <p className="mt-1 text-body-sm text-toss-ink-2">{GUIDE_CLASS_TEXT}</p>
        </Step>
      </ol>
    </section>
  );
}

export default function DoneView({
  m,
  pay,
  guide,
}: {
  m: Pick<MembershipRow, "amount" | "provider" | "current_period_end" | "next_billing_at">;
  pay: { amount: number; receiptUrl: string | null } | null;
  /** 단톡방 주소·참여 코드. 안내문이 설정되지 않았으면 null 이고 시작 안내를 그리지 않는다 */
  guide: TeambiblGuide | null;
}) {
  const monthly = won(m.amount || TEAMBIBL_MONTHLY_AMOUNT);
  const provider = m.provider === "portone" ? "신용·체크카드 (포트원)" : "토스페이먼츠 카드";

  return (
    <main className="toss-ui flex min-h-[calc(100dvh-var(--nav-h))] flex-col items-center bg-toss-bg px-4 py-6 sm:justify-center sm:px-6 sm:py-14">
      <div className="w-full max-w-[480px]">
        <div className={TOSS_PANEL}>
          <div className="flex items-center justify-between gap-3 px-5 pt-5 sm:px-7 sm:pt-6">
            <span className={TOSS_MERCHANT}>{MERCHANT_NAME}</span>
            <span className={TOSS_TAG}>결제 완료</span>
          </div>

          <section className="px-5 pb-6 pt-8 text-center sm:px-7 sm:pb-7">
            <span className="mx-auto grid size-14 place-items-center rounded-full bg-toss-blue text-toss-white">
              <CheckIcon size={24} />
            </span>
            <h1 className="mt-5 text-[22px] font-bold leading-snug tracking-[-0.02em] text-toss-ink">팀비블 멤버십이 시작됐습니다</h1>
            <p className="mt-2 text-body-sm text-toss-ink-2">
              {guide ? "아래 안내는 마이페이지에서 다시 볼 수 있습니다." : "1:1 컨설팅 일정은 따로 연락드립니다."}
            </p>
          </section>

          {guide && (
            <>
              <div className={TOSS_BAND} />
              <StartGuide guide={guide} />
            </>
          )}
          <div className={TOSS_BAND} />

          <section aria-labelledby="teambibl-paid" className={TOSS_SECTION}>
            <h2 id="teambibl-paid" className={TOSS_H2}>
              결제 내역
            </h2>
            <dl className="mt-4 divide-y divide-toss-line rounded-2xl bg-toss-fill px-5 py-4 text-left text-body-sm">
              <Row label="상품" value={TEAMBIBL_PRODUCT_NAME} />
              <Row label="결제 금액" value={pay ? won(pay.amount) : monthly} />
              <Row label="이용 기간" value={`${formatKoDay(m.current_period_end)}까지`} />
              <Row label="다음 결제" value={`${formatKoDay(m.next_billing_at)} · ${monthly}`} />
              <Row label="결제수단" value={provider} />
            </dl>

            <p className="mt-4 text-caption text-toss-ink-3">
              해지는 마이페이지에서 언제든 할 수 있습니다.
              {pay?.receiptUrl && (
                <>
                  {" "}
                  <a href={pay.receiptUrl} target="_blank" rel="noopener noreferrer" className={`${TOSS_LINK} inline-flex items-center gap-1`}>
                    영수증 보기
                    <ExternalLinkIcon size={16} />
                  </a>
                </>
              )}
            </p>

            <div className="mt-7 grid gap-2">
              <Link href="/classroom/teambibl" className={TOSS_BTN}>
                강의실로 가기
              </Link>
              <Link href="/mypage" className={TOSS_BTN_2}>
                마이페이지
              </Link>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
