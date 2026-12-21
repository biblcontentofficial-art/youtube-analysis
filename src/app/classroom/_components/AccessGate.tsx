/**
 * 강의실 잠김 안내와 열람 기간 한 줄. 잠김 화면에는 강의 목록·강의 제목·영상 ID·영상 썸네일을 넘기지 않는다.
 * 소유자 요청 2026-12-21: 강의실은 팀비블 멤버만. 멤버가 아닌 로그인 회원에게는 잠김 안내(LockedPage)만 보여 주고
 * 1:1 유튜브 컨설팅(/teambibl)으로 안내한다. 처음 보는 회원 문구는 네비 '팀비블 강의실' 안내 창과 같다(gateCopy.ts).
 * 근거: DESIGN.md 6.4(실버 라벨) · 6.5(흰 주 버튼 하나) · 6.29(잠금은 자물쇠 아이콘·흐린 미리보기 없이 글자로)
 */
import Link from "next/link";
import type { CourseAccess } from "@/lib/courseAccess";
import { safeNextPath } from "@/lib/safeRedirect";
import { buttonClass, cx } from "@/components/ui/button";
import { CLASSROOM_GATE, GATE_LABEL_CLASS } from "./gateCopy";
import { formatKoDate } from "./format";

/**
 * 로그인 화면 주소. 로그인 뒤 이 강의실 경로로 돌아온다
 * (미들웨어·로그인 화면과 같은 redirect_url, 같은 사이트 경로만 safeNextPath).
 */
export function classroomSignInUrl(path: string): string {
  return `/sign-in?redirect_url=${encodeURIComponent(safeNextPath(path, "/classroom"))}`;
}

/** 잠긴 이유별 제목·본문. 기간이 끝났거나 결제가 밀렸거나 취소된 경우, 그 밖(처음 보는 회원)은 안내 창과 같은 문구 */
export function lockedCopy(access: CourseAccess): { title: string; body: string } {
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
  return { title: CLASSROOM_GATE.title, body: CLASSROOM_GATE.body };
}

/** VOD 잠김 안내. 잠김 화면의 제목이 페이지 제목(h1)이다 */
export function LockedPanel({ access }: { access: CourseAccess }) {
  const { title, body } = lockedCopy(access);
  const email = access.user?.email;
  return (
    <section aria-labelledby="classroom-locked" className="rounded-panel border border-line bg-surface p-6 md:p-10">
      <p lang="en" className={cx(GATE_LABEL_CLASS, "md:text-base md:leading-6")}>
        {CLASSROOM_GATE.label}
      </p>
      <h1 id="classroom-locked" className="mt-3 text-title text-fg md:text-h3">
        {title}
      </h1>
      <p className="mt-3 text-body-sm text-fg-2 md:text-ui">{body}</p>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        <li className="py-3 text-body-sm text-fg-2">{CLASSROOM_GATE.liveklassNote}</li>
        {email && (
          <li className="py-3 text-body-sm text-fg-3">
            {CLASSROOM_GATE.emailPrefix} <span className="font-semibold text-fg-2 wrap-anywhere">{email}</span>
          </li>
        )}
      </ul>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link href={CLASSROOM_GATE.ctaHref} prefetch={false} className={buttonClass({ variant: "primary", size: "lg" })}>
          {CLASSROOM_GATE.ctaLabel}
        </Link>
      </div>
    </section>
  );
}

/** 잠김 안내만 있는 화면(강의 목록·강의 화면 공용). 강의 목록·강의 제목·플레이어·사이드바를 그리지 않는다 */
export function LockedPage({ access }: { access: CourseAccess }) {
  return (
    <main id="main" className="mx-auto max-w-wide px-6 py-10 md:py-14 lg:px-8">
      <div className="mx-auto max-w-2xl">
        <LockedPanel access={access} />
      </div>
    </main>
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
