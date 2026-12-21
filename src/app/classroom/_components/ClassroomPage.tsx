/**
 * 강의실 한 화면(서버). /classroom/[slug] 와 /classroom/[slug]/[번호] 가 같이 쓴다(소유자 요청 2026-12-21
 * '라이브클래스 강의 목록처럼, 강의를 누르면 바로 재생'). 왼쪽 플레이어 + 오른쪽 커리큘럼은 Classroom.tsx(클라이언트)가 그린다.
 *
 * 권한: 로그인 안 했으면 로그인 뒤 이 주소로 돌아오게 보내고, 멤버가 아니면 잠김 안내(LockedPage)만 그린다.
 * 그때는 강의 목록·강의 제목·영상 ID 를 읽지도 않는다(HTML·RSC 응답 어디에도 없음). 멤버에게만 강의 목록과
 * 영상 ID 를 함께 내려 보내, 목록에서 강의를 누르면 페이지를 다시 부르지 않고 같은 플레이어에서 바로 재생한다.
 * 없는 강의 번호는 멤버에게만 404(멤버가 아니면 같은 잠김 안내라 강의 수가 드러나지 않는다).
 */
import "server-only";
import { notFound, redirect } from "next/navigation";
import { getCourseAccess } from "@/lib/courseAccess";
import { getCourse, getCourseVideoIds, getCurriculum, getProgress, type LessonMeta, type ProgressRow } from "@/lib/courseDb";
import { LockedPage, accessSummary, classroomSignInUrl } from "./AccessGate";
import Classroom, { type ClassroomLesson, type ClassroomProgress, type ClassroomSection } from "./Classroom";

/** 이어서 볼 강의: 마지막으로 연 강의(완료했으면 그다음), 없으면 처음 강의 */
function pickResume(lessons: LessonMeta[], progress: Map<string, ProgressRow>): LessonMeta | null {
  if (lessons.length === 0) return null;
  let last: ProgressRow | null = null;
  for (const p of progress.values()) {
    if (!last || new Date(p.updatedAt).getTime() > new Date(last.updatedAt).getTime()) last = p;
  }
  if (!last) return lessons[0];
  const i = lessons.findIndex((l) => l.id === last.lessonId);
  if (i < 0) return lessons[0];
  return last.completedAt && i + 1 < lessons.length ? lessons[i + 1] : lessons[i];
}

export default async function ClassroomPage({ slug, lessonNo }: { slug: string; lessonNo: number | null }) {
  const course = await getCourse(slug);
  if (!course || !course.published) notFound();

  const path = lessonNo === null ? `/classroom/${course.slug}` : `/classroom/${course.slug}/${lessonNo}`;
  const access = await getCourseAccess(course.slug);
  if (!access.user) redirect(classroomSignInUrl(path));
  if (!access.allowed) return <LockedPage access={access} />;

  // 여기부터는 볼 수 있는 회원만
  const sections = await getCurriculum(course.slug);
  const lessons = sections.flatMap((s) => s.lessons);
  if (lessons.length === 0) {
    return (
      <main id="main" className="mx-auto max-w-wide px-6 py-10 md:py-14 lg:px-8">
        <div className="mx-auto flex max-w-2xl flex-col items-start gap-2 rounded-card border border-line bg-surface p-6 md:p-8">
          <h1 className="text-ui font-semibold text-fg">강의 목록을 준비하고 있습니다</h1>
          <p className="text-body-sm text-fg-3">곧 주차별 강의가 여기에 올라옵니다.</p>
        </div>
      </main>
    );
  }

  // 권한을 통과한 경우에만(위 access.allowed) 영상 ID 를 읽는다
  const [videoIds, progress] = await Promise.all([
    getCourseVideoIds(course.slug),
    getProgress(access.user.id, lessons.map((l) => l.id)).catch(() => new Map<string, ProgressRow>()),
  ]);
  const initial = lessonNo === null ? pickResume(lessons, progress) : lessons.find((l) => l.lessonNo === lessonNo);
  if (!initial) notFound();

  const toLesson = (l: LessonMeta, weekTitle: string): ClassroomLesson => ({
    id: l.id,
    no: l.lessonNo,
    title: l.title,
    weekTitle,
    durationSec: l.durationSec,
    videoId: videoIds.get(l.id) ?? null,
  });
  const clientSections: ClassroomSection[] = sections.map((s) => ({
    id: s.id,
    title: s.title,
    lessons: s.lessons.map((l) => toLesson(l, s.title)),
  }));
  const clientProgress: ClassroomProgress = {};
  for (const [id, p] of progress) {
    clientProgress[id] = { done: !!p.completedAt, pos: p.lastPositionSec ?? 0 };
  }

  return (
    <Classroom
      slug={course.slug}
      userId={access.user.id}
      courseTitle={course.title}
      summary={accessSummary(access)}
      sections={clientSections}
      progress={clientProgress}
      initialLessonId={initial.id}
      fromResume={lessonNo === null}
    />
  );
}
