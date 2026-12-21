/**
 * 관리자 VOD 닫기 (isAdmin 만).
 *   POST /api/admin/courses/revoke  { course, email?, userId? }  (목록의 행은 userId, 사전 등록은 email)
 *   수강 등록은 status=revoked(기록은 남김), 아직 옮기지 않은 사전 등록은 지운다.
 *   월 멤버십(teambibl_memberships)은 건드리지 않는다(결제 쪽 관리자 화면에서 해지).
 */
import { NextResponse } from "next/server";
import { getCourse, revokeCourseAccess } from "@/lib/courseDb";
import { requireAdmin } from "@/lib/courseAdmin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.status === 401 ? "Unauthorized" : "Forbidden" }, { status: guard.status });
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다" }, { status: 400 });
  }
  const course = await getCourse(typeof body.course === "string" ? body.course : "");
  if (!course) return NextResponse.json({ error: "강의를 찾을 수 없습니다" }, { status: 404 });
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!email && !userId) return NextResponse.json({ error: "이메일을 넣어 주세요" }, { status: 400 });

  const res = await revokeCourseAccess({ email, userId, courseSlug: course.slug });
  if (res.error) return NextResponse.json({ error: "닫지 못했습니다" }, { status: 500 });
  return NextResponse.json(res);
}
