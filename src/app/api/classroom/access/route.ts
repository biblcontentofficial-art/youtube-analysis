/**
 * 강의실(팀비블 VOD)을 열 수 있는지. 전역 네비 '강의듣기'가 누르기 전에 한 번 읽는다(소유자 요청 2026-12-21).
 * GET /api/classroom/access
 *   로그인 안 함 → { allowed: false, loggedIn: false } (401 을 쓰지 않는다. 네비는 그냥 이동하고 로그인은 미들웨어가 맡는다)
 *   로그인함     → { allowed, loggedIn: true }
 *   판정 실패    → 503 { allowed: false, error } (네비는 '모름'으로 보고 이동, 강의실 페이지가 다시 판정한다)
 * 판정은 강의실 페이지와 같은 getCourseAccess 하나. 영상 ID·강의 목록·멤버십 기간은 돌려주지 않는다.
 * 사람마다 답이 달라 캐시하지 않는다(Cache-Control: no-store).
 */
import { NextResponse } from "next/server";
import { getCourseAccess } from "@/lib/courseAccess";
import { TEAMBIBL_COURSE_SLUG } from "@/lib/courseDb";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const access = await getCourseAccess(TEAMBIBL_COURSE_SLUG);
    if (!access.user) {
      return NextResponse.json({ allowed: false, loggedIn: false }, { headers: NO_STORE });
    }
    return NextResponse.json({ allowed: access.allowed, loggedIn: true }, { headers: NO_STORE });
  } catch {
    return NextResponse.json({ allowed: false, error: "확인하지 못했습니다" }, { status: 503, headers: NO_STORE });
  }
}
