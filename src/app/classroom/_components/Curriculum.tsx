/**
 * 주차별 강의 목록(강의 목록 화면)과 사이드바 내비(강의 화면). 영상 ID·썸네일은 쓰지 않는다(제목·길이·진도만).
 * 근거: DESIGN.md 6.10 목록 · 6.12 태그 · 6.14 단계 숫자(실버) · 6.26 사이드바 내비(완료는 체크 맨 SVG fg-3 + sr-only '완료')
 */
import Link from "next/link";
import type { LessonMeta, ProgressRow, SectionWithLessons } from "@/lib/courseDb";
import { badgeClass } from "@/components/ui/badge";
import { cx } from "@/components/ui/button";
import { CheckIcon } from "@/components/ui/icons";
import { formatDuration, formatTotal, lessonNumber } from "./format";
import ScrollCurrentIntoView from "./ScrollCurrentIntoView";

function lessonHref(slug: string, lesson: LessonMeta) {
  return `/classroom/${slug}/${lesson.lessonNo}`;
}

function LessonState({ lesson, done }: { lesson: LessonMeta; done: boolean }) {
  if (done) {
    return (
      <>
        <CheckIcon size={16} className="text-fg-3" />
        <span className="sr-only">완료</span>
      </>
    );
  }
  if (!lesson.hasVideo) return <span className={badgeClass("neutral")}>준비 중</span>;
  return null;
}

/** 강의 목록 화면: 주차마다 묶음. canOpen 이 false 면 미리보기 강의만 링크 */
export function CurriculumList({
  slug,
  sections,
  progress,
  canOpen,
}: {
  slug: string;
  sections: SectionWithLessons[];
  progress: Map<string, ProgressRow>;
  canOpen: boolean;
}) {
  return (
    <div className="space-y-10">
      {sections.map((sec) => {
        const total = sec.lessons.reduce((acc, l) => acc + (l.durationSec ?? 0), 0);
        return (
          <section key={sec.id} aria-labelledby={`week-${sec.weekNo}`}>
            <div className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
              <h2 id={`week-${sec.weekNo}`} className="text-h4 text-fg">
                {sec.title}
              </h2>
              <p className="tnum shrink-0 text-caption text-fg-3">
                {sec.lessons.length}강{total > 0 ? ` · ${formatTotal(total)}` : ""}
              </p>
            </div>
            <ol className="divide-y divide-line-soft">
              {sec.lessons.map((l) => {
                const done = !!progress.get(l.id)?.completedAt;
                const open = canOpen || l.isPreview;
                const inner = (
                  <>
                    <span className="tnum text-body-sm font-bold text-silver">{lessonNumber(l.lessonNo)}</span>
                    <span className="min-w-0">
                      <span className={cx("line-clamp-2 text-ui font-medium", open ? "text-fg-1" : "text-fg-2")}>{l.title}</span>
                      {l.isPreview && !canOpen && (
                        <span className="mt-1 block">
                          <span className={badgeClass("neutral")}>미리보기</span>
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="tnum text-caption text-fg-3">{formatDuration(l.durationSec)}</span>
                      <LessonState lesson={l} done={done} />
                    </span>
                  </>
                );
                const row = "grid min-h-11 grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-3 py-3";
                return (
                  <li key={l.id}>
                    {open ? (
                      <Link
                        href={lessonHref(slug, l)}
                        prefetch={false}
                        className={cx(row, "-mx-3 rounded-md px-3 transition-colors duration-150 hover:bg-surface-2")}
                      >
                        {inner}
                      </Link>
                    ) : (
                      <div className={row}>{inner}</div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

/** 강의 화면 사이드바: 지금 강의 aria-current, 완료 체크 */
export function CurriculumNav({
  slug,
  sections,
  progress,
  currentId,
  canOpen,
}: {
  slug: string;
  sections: SectionWithLessons[];
  progress: Map<string, ProgressRow>;
  currentId: string;
  canOpen: boolean;
}) {
  return (
    <nav
      id="classroom-curriculum"
      aria-label="커리큘럼"
      className="rounded-card border border-line bg-surface p-2 lg:sticky lg:top-[calc(var(--nav-h)+1rem)] lg:max-h-[calc(100dvh-var(--nav-h)-2rem)] lg:overflow-y-auto"
    >
      {sections.map((sec, i) => (
        <div key={sec.id}>
          {i > 0 && <div aria-hidden="true" className="my-2 h-px bg-line-soft" />}
          <p className="px-3 pb-1 pt-3 text-caption text-fg-3">{sec.title}</p>
          <ul>
            {sec.lessons.map((l) => {
              const current = l.id === currentId;
              const done = !!progress.get(l.id)?.completedAt;
              const open = canOpen || l.isPreview;
              const item = cx(
                "flex h-10 items-center justify-between gap-2 rounded-md px-3 text-body-sm pointer-coarse:h-11",
                current ? "bg-surface-2 font-semibold text-fg" : open ? "text-fg-2" : "text-fg-3",
              );
              const label = (
                <>
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="tnum shrink-0 text-caption text-fg-3">{lessonNumber(l.lessonNo)}</span>
                    <span className="truncate">{l.title}</span>
                  </span>
                  {done && (
                    <>
                      <CheckIcon size={16} className="text-fg-3" />
                      <span className="sr-only">완료</span>
                    </>
                  )}
                </>
              );
              return (
                <li key={l.id}>
                  {open ? (
                    <Link
                      href={lessonHref(slug, l)}
                      prefetch={false}
                      aria-current={current ? "page" : undefined}
                      data-current-lesson={current ? "" : undefined}
                      title={l.title}
                      className={cx(item, "transition-colors duration-150 hover:bg-surface-2 hover:text-fg")}
                    >
                      {label}
                    </Link>
                  ) : (
                    <span
                      className={item}
                      title={l.title}
                      aria-current={current ? "page" : undefined}
                      data-current-lesson={current ? "" : undefined}
                    >
                      {label}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <ScrollCurrentIntoView containerId="classroom-curriculum" />
    </nav>
  );
}
