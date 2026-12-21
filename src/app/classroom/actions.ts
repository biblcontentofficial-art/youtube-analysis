"use server";

/**
 * 강의실 진도 저장(서버 액션). 강의마다 그 강의를 볼 권한(courseAccess)을 다시 확인한 뒤에만 쓴다.
 * - openLessonAction: 강의를 열었다(이어서 보기 기준)
 * - saveLessonPositionAction: 본 위치(초). 플레이어가 재생 중 15초마다·화면을 떠날 때 보낸다
 * - setLessonCompleteAction: 완료 표시·취소(목록·사이드바 체크를 다시 그린다)
 */
import { revalidatePath } from "next/cache";
import { canWatchLesson, getCourseAccess } from "@/lib/courseAccess";
import { getLessonCourse, saveLessonPosition, setLessonCompleted, touchLesson } from "@/lib/courseDb";

const MAX_POSITION_SEC = 6 * 60 * 60;

async function authorize(lessonId: unknown): Promise<{ userId: string; courseSlug: string } | null> {
  if (typeof lessonId !== "string") return null;
  const lesson = await getLessonCourse(lessonId);
  if (!lesson) return null;
  const access = await getCourseAccess(lesson.courseSlug);
  if (!access.user || !canWatchLesson(access, lesson)) return null;
  return { userId: access.user.id, courseSlug: lesson.courseSlug };
}

export async function openLessonAction(lessonId: string): Promise<void> {
  const ok = await authorize(lessonId);
  if (!ok) return;
  await touchLesson(ok.userId, lessonId).catch(() => {});
}

export async function saveLessonPositionAction(lessonId: string, positionSec: number): Promise<void> {
  if (typeof positionSec !== "number" || !Number.isFinite(positionSec)) return;
  const sec = Math.min(MAX_POSITION_SEC, Math.max(0, Math.floor(positionSec)));
  const ok = await authorize(lessonId);
  if (!ok) return;
  await saveLessonPosition(ok.userId, lessonId, sec).catch(() => {});
}

export async function setLessonCompleteAction(lessonId: string, done: boolean): Promise<{ ok: boolean }> {
  const ok = await authorize(lessonId);
  if (!ok) return { ok: false };
  try {
    await setLessonCompleted(ok.userId, lessonId, done === true);
  } catch {
    return { ok: false };
  }
  revalidatePath(`/classroom/${ok.courseSlug}`, "layout");
  revalidatePath("/mypage");
  return { ok: true };
}
