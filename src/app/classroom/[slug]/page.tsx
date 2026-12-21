/**
 * /classroom/[slug] 강의 목록: 주차별 강의·진도·이어서 보기.
 * 권한이 없으면 잠김 안내 + 커리큘럼 제목만(영상 ID·썸네일은 내려보내지 않는다).
 * 근거: DESIGN.md 6.4 섹션 헤더 · 6.7 앱 카드 · 6.23 진도 막대(채움 chart-1, 완료는 글자) · 6.20 빈 상태
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCourseAccess } from "@/lib/courseAccess";
import { getCourse, getCurriculum, getProgress, type LessonMeta, type ProgressRow } from "@/lib/courseDb";
import { SectionHeader } from "@/components/ui/section-header";
import { buttonClass } from "@/components/ui/button";
import { LockedPanel, accessSummary } from "../_components/AccessGate";
import { CurriculumList } from "../_components/Curriculum";
import { formatTotal, lessonNumber } from "../_components/format";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await getCourse(params.slug);
  return { title: course ? `${course.title} · 강의실` : "강의실" };
}

/** 이어서 볼 강의: 마지막으로 연 강의(완료했으면 그다음), 없으면 처음 강의 */
function pickResume(lessons: LessonMeta[], progress: Map<string, ProgressRow>): { lesson: LessonMeta; started: boolean } | null {
  if (lessons.length === 0) return null;
  let last: ProgressRow | null = null;
  for (const p of progress.values()) {
    if (!last || new Date(p.updatedAt).getTime() > new Date(last.updatedAt).getTime()) last = p;
  }
  if (!last) return { lesson: lessons[0], started: false };
  const i = lessons.findIndex((l) => l.id === last.lessonId);
  if (i < 0) return { lesson: lessons[0], started: false };
  const next = last.completedAt && i + 1 < lessons.length ? lessons[i + 1] : lessons[i];
  return { lesson: next, started: true };
}

export default async function ClassroomCoursePage({ params }: Props) {
  const course = await getCourse(params.slug);
  if (!course || !course.published) notFound();

  const access = await getCourseAccess(course.slug);
  if (!access.user) redirect("/sign-in");

  const sections = await getCurriculum(course.slug);
  const lessons = sections.flatMap((s) => s.lessons);
  const totalSec = lessons.reduce((acc, l) => acc + (l.durationSec ?? 0), 0);
  const progress = access.allowed
    ? await getProgress(access.user.id, lessons.map((l) => l.id)).catch(() => new Map<string, ProgressRow>())
    : new Map<string, ProgressRow>();
  const done = lessons.filter((l) => progress.get(l.id)?.completedAt).length;
  const pct = lessons.length ? Math.round((done / lessons.length) * 100) : 0;
  const resume = access.allowed ? pickResume(lessons, progress) : null;
  const summary = accessSummary(access);

  return (
    <main id="main" className="mx-auto max-w-wide px-6 pb-16 pt-8 md:pt-12 lg:px-8">
      <SectionHeader caption="팀비블 멤버 전용 강의실" label="CLASSROOM" />
      <div className="mx-auto max-w-3xl">
        <h1 className="text-h3 text-fg md:text-h2">{course.title}</h1>
        {lessons.length > 0 && (
          <p className="tnum mt-3 text-body-sm text-fg-3 md:text-ui">
            {sections.length}주차 · {lessons.length}강{totalSec > 0 ? ` · 총 ${formatTotal(totalSec)}` : ""}
          </p>
        )}

        <div className="mt-8">
          {access.allowed ? (
            <section aria-labelledby="classroom-progress" className="rounded-card border border-line bg-surface p-5 md:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 id="classroom-progress" className="text-body-sm font-semibold text-fg-2">
                  진도
                </h2>
                {summary && <p className="text-caption text-fg-3">{summary}</p>}
              </div>
              <p className="tnum mt-3 text-h4 font-extrabold text-fg">
                {done} / {lessons.length}강 완료
              </p>
              <div
                role="progressbar"
                aria-label="강의 진도"
                aria-valuemin={0}
                aria-valuemax={lessons.length}
                aria-valuenow={done}
                className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
              >
                <div className="h-full bg-chart-1" style={{ width: `${pct}%` }} />
              </div>
              {resume && (
                <div className="mt-5 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <p className="min-w-0 text-body-sm text-fg-2">
                    <span className="text-fg-3">{resume.started ? "이어서 볼 강의" : "첫 강의"}</span>{" "}
                    <span className="tnum font-semibold text-fg">{lessonNumber(resume.lesson.lessonNo)}</span>{" "}
                    {resume.lesson.title}
                  </p>
                  <Link
                    href={`/classroom/${course.slug}/${resume.lesson.lessonNo}`}
                    prefetch={false}
                    className={buttonClass({ variant: "primary" })}
                  >
                    {resume.started ? "이어서 보기" : "처음부터 보기"}
                  </Link>
                </div>
              )}
            </section>
          ) : (
            <LockedPanel access={access} lessonCount={lessons.length} />
          )}
        </div>

        <div className="mt-12">
          {lessons.length === 0 ? (
            <div className="flex flex-col items-start gap-2 rounded-card border border-line bg-surface p-6 md:p-8">
              <p className="text-ui font-semibold text-fg">강의 목록을 준비하고 있습니다</p>
              <p className="text-body-sm text-fg-3">곧 주차별 강의가 여기에 올라옵니다.</p>
            </div>
          ) : (
            <CurriculumList slug={course.slug} sections={sections} progress={progress} canOpen={access.allowed} />
          )}
        </div>
      </div>
    </main>
  );
}
