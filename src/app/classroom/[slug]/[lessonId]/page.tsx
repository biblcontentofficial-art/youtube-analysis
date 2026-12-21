/**
 * /classroom/[slug]/[lessonId] 강의 화면. lessonId 는 강의 번호(1~91).
 * 영상 ID 는 courseAccess 로 권한을 확인한 뒤에만 읽어 플레이어에 넘긴다. 권한이 없으면 잠김 안내만.
 * 근거: DESIGN.md 6.26 사이드바 내비 · 6.32 뒤로가기 글자 링크 · 6.18 상태 화면
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { canWatchLesson, getCourseAccess } from "@/lib/courseAccess";
import { getCourse, getCurriculum, getLessonVideoId, getProgress, type ProgressRow } from "@/lib/courseDb";
import { LockedPanel } from "../../_components/AccessGate";
import { CurriculumNav } from "../../_components/Curriculum";
import LessonPlayer from "../../_components/LessonPlayer";
import { formatDuration, lessonNumber } from "../../_components/format";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string; lessonId: string } };

const TEXT_LINK =
  "inline-flex h-11 items-center gap-1.5 text-body-sm font-medium text-fg-3 transition-colors duration-150 hover:text-fg";

function parseLessonNo(raw: string): number | null {
  return /^\d{1,4}$/.test(raw) ? Number(raw) : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await getCourse(params.slug);
  return { title: course ? `${course.title} · 강의실` : "강의실" };
}

export default async function LessonPage({ params }: Props) {
  const course = await getCourse(params.slug);
  if (!course || !course.published) notFound();
  const lessonNo = parseLessonNo(params.lessonId);
  if (lessonNo === null) notFound();

  const access = await getCourseAccess(course.slug);
  if (!access.user) redirect("/sign-in");

  const sections = await getCurriculum(course.slug);
  const lessons = sections.flatMap((s) => s.lessons);
  const index = lessons.findIndex((l) => l.lessonNo === lessonNo);
  if (index < 0) notFound();
  const lesson = lessons[index];
  const section = sections.find((s) => s.id === lesson.sectionId);
  const prev = index > 0 ? lessons[index - 1] : null;
  const next = index + 1 < lessons.length ? lessons[index + 1] : null;

  // 권한을 통과한 경우에만 영상 ID 를 읽는다
  const watch = canWatchLesson(access, lesson);
  const videoId = watch ? await getLessonVideoId(lesson.id) : null;
  const progress = access.allowed
    ? await getProgress(access.user.id, lessons.map((l) => l.id)).catch(() => new Map<string, ProgressRow>())
    : watch
      ? await getProgress(access.user.id, [lesson.id]).catch(() => new Map<string, ProgressRow>())
      : new Map<string, ProgressRow>();
  const mine = progress.get(lesson.id);
  const listHref = `/classroom/${course.slug}`;

  return (
    <main id="main" className="mx-auto max-w-wide px-6 pb-16 pt-4 md:pt-6 lg:px-8">
      <Link href={listHref} className={TEXT_LINK}>
        <span aria-hidden="true">←</span> 강의 목록
      </Link>

      <div className="mt-2 grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="min-w-0">
          {watch && videoId ? (
            <LessonPlayer
              key={lesson.id}
              lessonId={lesson.id}
              videoId={videoId}
              title={lesson.title}
              durationSec={lesson.durationSec}
              startSec={mine?.lastPositionSec ?? 0}
              completed={!!mine?.completedAt}
            />
          ) : watch ? (
            <div className="flex aspect-video w-full flex-col items-start justify-center gap-2 rounded-card border border-line bg-surface p-6 md:p-10">
              <p className="text-ui font-semibold text-fg">이 강의 영상은 준비하고 있습니다</p>
              <p className="text-body-sm text-fg-3">올라오는 대로 이 자리에서 바로 볼 수 있습니다. 다른 강의부터 들어 주세요.</p>
            </div>
          ) : (
            <LockedPanel access={access} lessonCount={lessons.length} compact />
          )}

          <div className="mt-6 border-t border-line pt-5">
            <p className="tnum text-caption text-fg-3">
              {section?.title} · {lessonNumber(lesson.lessonNo)}강
              {lesson.durationSec ? ` · ${formatDuration(lesson.durationSec)}` : ""}
            </p>
            <h1 className="mt-2 text-title text-fg md:text-h3">{lesson.title}</h1>
          </div>

          <nav aria-label="이전·다음 강의" className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            {prev ? (
              <Link href={`${listHref}/${prev.lessonNo}`} prefetch={false} className={TEXT_LINK}>
                <span aria-hidden="true">←</span> 이전 강의
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link
                href={`${listHref}/${next.lessonNo}`}
                prefetch={false}
                className="inline-flex h-11 items-center gap-1.5 text-ui font-semibold text-fg transition-colors duration-150 hover:text-fg-2"
              >
                다음 강의 <span aria-hidden="true">→</span>
              </Link>
            )}
          </nav>
        </div>

        <aside className="min-w-0">
          <CurriculumNav
            slug={course.slug}
            sections={sections}
            progress={progress}
            currentId={lesson.id}
            canOpen={access.allowed}
          />
        </aside>
      </div>
    </main>
  );
}
