/**
 * 마이페이지 '내 강의' 카드(팀비블 VOD). 볼 수 있거나, 예전에 볼 수 있었던 회원(기간 끝남·취소)에게만 보인다.
 * loadMyCourse 가 서버에서 권한·진도를 읽고, MyCourseCard 는 그리기만 한다(영상 ID 는 다루지 않음).
 * 근거: DESIGN.md 6.7 앱 카드 · 6.23 진도 막대(채움 chart-1, 완료는 글자) · 6.5 글자 링크
 */
import Link from "next/link";
import { getCourseAccess } from "@/lib/courseAccess";
import { TEAMBIBL_COURSE_SLUG, getCourse, getCurriculum, getProgress, type ProgressRow } from "@/lib/courseDb";
import { accessSummary, lockedCopy } from "@/app/classroom/_components/AccessGate";
import { CLASSROOM_GATE } from "@/app/classroom/_components/gateCopy";

export interface MyCourse {
  slug: string;
  title: string;
  allowed: boolean;
  /** 열려 있으면 기간 한 줄, 닫혀 있으면 끝난 이유 */
  note: string;
  done: number;
  total: number;
}

/** 보여 줄 강의가 없으면 null(섹션을 그리지 않는다). 실패해도 마이페이지는 그대로 */
export async function loadMyCourse(): Promise<MyCourse | null> {
  try {
    const access = await getCourseAccess(TEAMBIBL_COURSE_SLUG);
    if (!access.user) return null;
    // 관리자는 '관리자 계정으로 보고 있습니다'로 보여 준다. 아무 기록이 없는 일반 회원에게는 숨긴다
    if (!access.allowed && !access.enrollment && !access.membership) return null;
    const course = await getCourse(TEAMBIBL_COURSE_SLUG);
    if (!course || !course.published) return null;
    // 강의 목록은 볼 수 있는 회원에게만 읽는다(닫힌 회원에게는 진도·강의 수를 보여 주지 않는다)
    const lessons = access.allowed ? (await getCurriculum(course.slug)).flatMap((s) => s.lessons) : [];
    const progress = access.allowed ? await getProgress(access.user.id, lessons.map((l) => l.id)) : new Map<string, ProgressRow>();
    const done = lessons.filter((l) => progress.get(l.id)?.completedAt).length;
    return {
      slug: course.slug,
      title: course.title,
      allowed: access.allowed,
      note: access.allowed ? (accessSummary(access) ?? "") : lockedCopy(access).title,
      done,
      total: lessons.length,
    };
  } catch {
    return null;
  }
}

const APP_CARD = "rounded-card border border-line bg-surface p-5 md:p-6";
const TEXT_LINK = "-mb-2 inline-flex h-11 items-center gap-1.5 text-ui font-semibold text-fg transition-colors hover:text-fg-2";

export function MyCourseCard({ course }: { course: MyCourse }) {
  const pct = course.total ? Math.round((course.done / course.total) * 100) : 0;
  return (
    <div className={APP_CARD}>
      <h3 className="text-ui font-semibold text-fg">{course.title}</h3>
      {course.note && <p className="mt-1 text-body-sm text-fg-3">{course.note}</p>}
      {course.allowed && course.total > 0 && (
        <>
          <p className="tnum mt-4 text-body-sm text-fg-2">
            {course.done} / {course.total}강 완료
          </p>
          <div
            role="progressbar"
            aria-label="강의 진도"
            aria-valuemin={0}
            aria-valuemax={course.total}
            aria-valuenow={course.done}
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
          >
            <div className="h-full bg-chart-1" style={{ width: `${pct}%` }} />
          </div>
        </>
      )}
      <div className="mt-3">
        {course.allowed ? (
          <Link href={`/classroom/${course.slug}`} className={TEXT_LINK}>
            강의실로 가기 <span aria-hidden="true">→</span>
          </Link>
        ) : (
          <Link href={CLASSROOM_GATE.ctaHref} prefetch={false} className={TEXT_LINK}>
            {CLASSROOM_GATE.ctaLabel} <span aria-hidden="true">→</span>
          </Link>
        )}
      </div>
    </div>
  );
}
