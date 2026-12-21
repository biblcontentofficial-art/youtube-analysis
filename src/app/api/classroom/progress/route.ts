/**
 * 강의실 진도 저장(소유자 요청 2026-12-21 강의실 한 화면). 강의마다 그 강의를 볼 권한(courseAccess)을 다시 확인한 뒤에만 쓴다.
 * POST /api/classroom/progress  (JSON 만)
 *   { lessonId, op: "open" }                         강의를 열었다(다음에 /classroom/[slug] 로 들어오면 이 강의부터)
 *   { lessonId, op: "position", positionSec }         본 위치(초). 재생 중 15초마다·일시정지·강의를 바꿀 때·화면을 떠날 때
 *   { lessonId, op: "complete", done }               완료 표시·취소
 *   → { ok: true } · 로그인 안 함 401 · 권한 없음 403 · 잘못된 요청 400/415 · 저장 실패 500
 *
 * 서버 액션을 쓰지 않는 이유: 강의실은 강의를 바꿀 때 주소만 history 로 바꾸는데, Next 는 서버 액션이 진행 중일 때
 * 주소가 바뀌면(뒤로 가기 포함) 그 액션 결과를 버리고 화면을 서버에서 다시 받아 그려 플레이어가 새로 만들어진다.
 * 이 경로는 보통 fetch 라 화면과 상관없다. 영상 ID·강의 목록은 돌려주지 않는다.
 */
import { NextResponse } from "next/server";
import { canWatchLesson, getCourseAccess } from "@/lib/courseAccess";
import { getLessonCourse, saveLessonPosition, setLessonCompleted, touchLesson } from "@/lib/courseDb";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_POSITION_SEC = 6 * 60 * 60;

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

export async function POST(req: Request) {
  // JSON 으로만 받는다(다른 사이트의 폼 전송을 막는다)
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    return reply({ ok: false, error: "잘못된 요청" }, 415);
  }
  let body: { lessonId?: unknown; op?: unknown; positionSec?: unknown; done?: unknown };
  try {
    body = await req.json();
  } catch {
    return reply({ ok: false, error: "잘못된 요청" }, 400);
  }
  const { lessonId, op } = body;
  if (typeof lessonId !== "string" || (op !== "open" && op !== "position" && op !== "complete")) {
    return reply({ ok: false, error: "잘못된 요청" }, 400);
  }
  if (op === "position" && (typeof body.positionSec !== "number" || !Number.isFinite(body.positionSec))) {
    return reply({ ok: false, error: "잘못된 요청" }, 400);
  }
  if (op === "complete" && typeof body.done !== "boolean") {
    return reply({ ok: false, error: "잘못된 요청" }, 400);
  }

  try {
    const lesson = await getLessonCourse(lessonId);
    if (!lesson) return reply({ ok: false, error: "잘못된 요청" }, 400);
    const access = await getCourseAccess(lesson.courseSlug);
    if (!access.user) return reply({ ok: false, error: "로그인이 필요합니다" }, 401);
    if (!canWatchLesson(access)) return reply({ ok: false, error: "권한이 없습니다" }, 403);
    const userId = access.user.id;

    if (op === "open") await touchLesson(userId, lessonId);
    if (op === "position") {
      const sec = Math.min(MAX_POSITION_SEC, Math.max(0, Math.floor(body.positionSec as number)));
      await saveLessonPosition(userId, lessonId, sec);
    }
    if (op === "complete") await setLessonCompleted(userId, lessonId, body.done === true);
    return reply({ ok: true });
  } catch {
    return reply({ ok: false, error: "저장하지 못했습니다" }, 500);
  }
}
