/**
 * 강의실 잠김 안내와 열람 기간 한 줄. 잠김 화면에는 영상 ID·영상 썸네일을 넘기지 않는다.
 * 근거: DESIGN.md 6.4(실버 라벨) · 6.5(흰 주 버튼 하나) · 6.29(잠금은 자물쇠 아이콘·흐린 미리보기 없이 글자로)
 */
import Link from "next/link";
import type { CourseAccess } from "@/lib/courseAccess";
import { buttonClass, cx } from "@/components/ui/button";
import { formatKoDate } from "./format";

const LABEL = "text-sm font-black leading-5 tracking-[0.25em] text-silver md:text-base md:leading-6";

export function lockedCopy(access: CourseAccess, lessonCount: number): { title: string; body: string } {
  const m = access.membership;
  const e = access.enrollment;
  if (m && !m.valid) {
    const end = formatKoDate(m.currentPeriodEnd);
    if (m.status === "past_due") {
      return {
        title: "이번 달 결제가 확인되지 않았습니다",
        body: "결제가 끝나면 VOD가 다시 열립니다. 카드 정보를 확인해 주세요.",
      };
    }
    return {
      title: "멤버십 이용 기간이 끝났습니다",
      body: end
        ? `${end}까지 이용하셨습니다. 멤버십을 다시 시작하면 VOD를 이어서 볼 수 있습니다.`
        : "멤버십을 다시 시작하면 VOD를 이어서 볼 수 있습니다.",
    };
  }
  if (e && !e.valid) {
    const end = formatKoDate(e.expiresAt);
    if (e.status === "active" && end) {
      return { title: "수강 기간이 끝났습니다", body: `${end}까지 볼 수 있는 수강 등록이었습니다.` };
    }
    return { title: "이 계정에는 수강 권한이 없습니다", body: "수강 등록이 취소되었습니다. 궁금한 점은 비블 카카오톡 채널로 문의해 주세요." };
  }
  return {
    title: "팀비블 멤버에게 열려 있습니다",
    body: `팀비블 1:1 유튜브 컨설팅 멤버십을 이용하는 동안 VOD ${lessonCount}강을 모두 볼 수 있습니다.`,
  };
}

/** VOD 잠김 안내. compact 는 플레이어 자리(강의 화면), 아니면 강의 목록 위 */
export function LockedPanel({
  access,
  lessonCount,
  compact = false,
}: {
  access: CourseAccess;
  lessonCount: number;
  compact?: boolean;
}) {
  const { title, body } = lockedCopy(access, lessonCount);
  const email = access.user?.email;
  return (
    <section
      aria-labelledby="classroom-locked"
      className={cx("rounded-panel border border-line bg-surface", compact ? "p-5 md:p-8" : "p-6 md:p-10")}
    >
      <p lang="en" className={LABEL}>
        MEMBERS ONLY
      </p>
      <h2 id="classroom-locked" className={cx("mt-3 text-fg", compact ? "text-h4 md:text-title" : "text-title md:text-h3")}>
        {title}
      </h2>
      <p className="mt-3 text-body-sm text-fg-2 md:text-ui">{body}</p>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        <li className="py-3 text-body-sm text-fg-2">
          라이브클래스에서 수강하신 분은 그때 쓰신 이메일과 같은 카카오·구글 계정으로 로그인하면 바로 열립니다.
        </li>
        {email && (
          <li className="py-3 text-body-sm text-fg-3">
            지금 로그인한 이메일 <span className="font-semibold text-fg-2 wrap-anywhere">{email}</span>
          </li>
        )}
      </ul>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link href="/teambibl" className={buttonClass({ variant: "primary", size: "lg" })}>
          팀비블 안내 보기
        </Link>
      </div>
    </section>
  );
}

/** 열려 있을 때 기간 한 줄(멤버십 이번 기간 끝 · 수강 기한 · 관리자) */
export function accessSummary(access: CourseAccess): string | null {
  if (!access.allowed) return null;
  if (access.via === "enrollment" && access.enrollment) {
    const end = formatKoDate(access.enrollment.expiresAt);
    return end ? `${end}까지 볼 수 있습니다` : "기간 제한 없이 볼 수 있습니다";
  }
  if (access.via === "membership" && access.membership) {
    const end = formatKoDate(access.membership.currentPeriodEnd);
    if (access.membership.status === "past_due") {
      // 갱신 결제를 다시 시도하는 3일 동안은 열어 둔다(src/lib/teambibl.ts membershipOpensVod)
      return "이번 달 결제가 되지 않아 매일 다시 시도하고 있습니다. 마이페이지에서 카드를 확인해 주세요";
    }
    return access.membership.status === "canceled"
      ? `멤버십을 해지하셨습니다. ${end}까지 볼 수 있습니다`
      : `멤버십 이용 중 · 이번 기간 ${end}까지`;
  }
  if (access.via === "admin") return "관리자 계정으로 보고 있습니다";
  return null;
}
