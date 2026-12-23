/**
 * 마이페이지 '팀비블 멤버십' 카드. 멤버십 행이 있는 회원에게만 보인다(없으면 섹션을 그리지 않는다).
 * loadMyMembership 이 서버에서 읽고, 카드는 그리기만 한다. 해지·해지 취소 버튼은 TeambiblMembershipActions(클라이언트).
 * 멤버십이 열려 있으면 단톡방 입장 버튼과 참여 코드도 보인다(주소·코드는 환경변수, teambiblGuide.ts).
 * 근거: DESIGN.md 6.7 앱 카드 · 6.12 배지 · 6.5 글자 링크
 */
import Link from "next/link";
import { badgeClass, type BadgeTone } from "@/components/ui/badge";
import { buttonClass } from "@/components/ui/button";
import { KakaoTalkIcon } from "@/components/ui/icons";
import {
  TEAMBIBL_GRACE_DAYS,
  TEAMBIBL_MONTHLY_AMOUNT,
  TEAMBIBL_PRODUCT_NAME,
  formatKoDay,
  membershipOpensVod,
  type MembershipStatus,
} from "@/lib/teambibl";
import { getMembership } from "@/lib/teambiblBilling";
import { GUIDE_CHAT_BUTTON, GUIDE_CHAT_RULES, GUIDE_CHAT_TITLE, GUIDE_MEETING_TEXT, type TeambiblGuide } from "@/lib/teambiblGuide";
import { teambiblGuide } from "@/lib/teambiblWelcome";
import TeambiblMembershipActions from "./TeambiblMembershipActions";

export interface MyMembership {
  status: MembershipStatus;
  /** canceled 인데 기간이 지났으면 끝난 것으로 본다 */
  open: boolean;
  amount: number;
  periodEnd: string;
  nextBilling: string;
  /** past_due: 다시 시도하는 마지막 날 */
  retryUntil: string;
  canResume: boolean;
  /** 단톡방 주소·참여 코드. 멤버십이 열려 있을 때만 채운다 */
  guide: TeambiblGuide | null;
}

export async function loadMyMembership(userId: string): Promise<MyMembership | null> {
  try {
    const m = await getMembership(userId);
    if (!m) return null;
    const open = membershipOpensVod(m);
    const retryEnd = m.next_billing_at ? new Date(new Date(m.next_billing_at).getTime() + TEAMBIBL_GRACE_DAYS * 86_400_000) : null;
    return {
      status: m.status,
      open,
      amount: m.amount || TEAMBIBL_MONTHLY_AMOUNT,
      periodEnd: formatKoDay(m.current_period_end),
      nextBilling: formatKoDay(m.next_billing_at),
      retryUntil: formatKoDay(retryEnd),
      canResume: m.status === "canceled" && open && !!m.billing_key,
      guide: open ? teambiblGuide() : null,
    };
  } catch {
    return null;
  }
}

const APP_CARD = "rounded-card border border-line bg-surface p-5 md:p-6";
const TEXT_LINK = "-mb-2 inline-flex h-11 items-center gap-1.5 text-ui font-semibold text-fg transition-colors hover:text-fg-2";

function badge(m: MyMembership): { tone: BadgeTone; text: string } {
  if (m.status === "active") return { tone: "accent", text: "이용 중 · 자동 결제" };
  if (m.status === "past_due") return { tone: "warn", text: "결제 확인 필요" };
  if (m.status === "canceled" && m.open) return { tone: "neutral", text: "해지됨 · 자동 결제 안 함" };
  return { tone: "neutral", text: "끝남" };
}

export function TeambiblMembershipCard({ membership: m }: { membership: MyMembership }) {
  const b = badge(m);
  const won = `${m.amount.toLocaleString("ko-KR")}원`;
  return (
    <div className={APP_CARD}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <h3 className="text-ui font-semibold text-fg">{TEAMBIBL_PRODUCT_NAME}</h3>
        <span className={badgeClass(b.tone)}>{b.text}</span>
      </div>

      {m.status === "active" && (
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-caption text-fg-3">다음 결제</dt>
            <dd className="tnum mt-1 text-ui font-semibold text-fg">
              {m.nextBilling} · {won}
            </dd>
          </div>
          <div>
            <dt className="text-caption text-fg-3">이번 이용 기간</dt>
            <dd className="tnum mt-1 text-ui font-semibold text-fg">{m.periodEnd}까지</dd>
          </div>
        </dl>
      )}
      {m.status === "canceled" && m.open && (
        <p className="mt-3 text-body-sm text-fg-2">
          {m.periodEnd}까지 VOD와 컨설팅을 이용할 수 있습니다. 그 뒤로는 결제되지 않습니다.
        </p>
      )}
      {m.status === "past_due" && (
        <p className="mt-3 text-body-sm text-fg-2">
          {m.nextBilling} 결제가 되지 않았습니다. {m.retryUntil}까지 등록한 카드로 매일 다시 시도하고, 그동안 VOD는 열려 있습니다. 카드를 바꾸려면 새 카드로 다시 결제해 주세요.
        </p>
      )}
      {!m.open && m.status !== "past_due" && (
        <p className="mt-3 text-body-sm text-fg-2">{m.periodEnd ? `${m.periodEnd}에 멤버십이 끝났습니다.` : "멤버십이 끝났습니다."}</p>
      )}

      {m.open && m.guide && (
        <div className="mt-5 border-t border-line pt-5">
          <h4 className="text-ui font-semibold text-fg">{GUIDE_CHAT_TITLE}</h4>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-3">
            <a href={m.guide.chatUrl} target="_blank" rel="noopener noreferrer" className={buttonClass({ variant: "kakao" })}>
              <KakaoTalkIcon size={20} />
              {GUIDE_CHAT_BUTTON}
            </a>
            {m.guide.chatCode && (
              <p className="text-body-sm text-fg-2">
                참여 코드 <span className="tnum ml-1 select-all text-ui font-semibold text-fg">{m.guide.chatCode}</span>
              </p>
            )}
          </div>
          <ul className="mt-3 space-y-1 text-body-sm text-fg-2">
            {[...GUIDE_CHAT_RULES, GUIDE_MEETING_TEXT].map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        {m.open && (
          <Link href="/classroom/teambibl" className={TEXT_LINK}>
            강의실로 가기 <span aria-hidden="true">→</span>
          </Link>
        )}
        {m.status === "past_due" && (
          <Link href="/payment/teambibl" className={TEXT_LINK}>
            새 카드로 결제 <span aria-hidden="true">→</span>
          </Link>
        )}
        {!m.open && m.status !== "past_due" && (
          <Link href="/teambibl" className={TEXT_LINK}>
            다시 시작하기 <span aria-hidden="true">→</span>
          </Link>
        )}
        <TeambiblMembershipActions
          canCancel={m.status === "active" || m.status === "past_due"}
          canResume={m.canResume}
          pastDue={m.status === "past_due"}
          periodEnd={m.periodEnd}
        />
      </div>
    </div>
  );
}
