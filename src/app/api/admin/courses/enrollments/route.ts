/**
 * 관리자 강의 수강 등록 (isAdmin 만).
 *   GET  /api/admin/courses/enrollments?course=teambibl   수강 등록·사전 등록 목록, 강의 수·영상 ID 수
 *   POST /api/admin/courses/enrollments                   이메일로 VOD 열기(여러 명 한 번에)
 *        { course, emails: string | string[], source: "admin" | "liveklass", expiresAt?: "YYYY-MM-DD" | null, note?: string }
 *        가입한 이메일 → course_enrollments(바로 열림), 아직 가입 전 → course_pending_enrollments(첫 로그인 때 열림).
 *        같은 이메일을 다시 보내면 기간·출처를 새 값으로 바꾼다(기간 연장).
 */
import { NextResponse } from "next/server";
import { grantCourseAccess, getCourse, type GrantResult } from "@/lib/courseDb";
import { MAX_EMAILS_PER_REQUEST, loadCourseAdminData, parseEndDate, requireAdmin, splitEmails } from "@/lib/courseAdmin";

export const dynamic = "force-dynamic";

function deny(status: 401 | 403) {
  return NextResponse.json({ error: status === 401 ? "Unauthorized" : "Forbidden" }, { status });
}

export async function GET(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return deny(guard.status);
  const slug = new URL(req.url).searchParams.get("course") ?? "";
  const data = await loadCourseAdminData(slug);
  if (!data) return NextResponse.json({ error: "강의를 찾을 수 없습니다" }, { status: 404 });
  return NextResponse.json(data);
}

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return deny(guard.status);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다" }, { status: 400 });
  }

  const slug = typeof body.course === "string" ? body.course : "";
  const course = await getCourse(slug);
  if (!course) return NextResponse.json({ error: "강의를 찾을 수 없습니다" }, { status: 404 });

  const source = body.source === "liveklass" ? "liveklass" : body.source === "admin" ? "admin" : null;
  if (!source) return NextResponse.json({ error: "출처는 admin 또는 liveklass 입니다" }, { status: 400 });

  const expiresAt = parseEndDate(body.expiresAt);
  if (expiresAt === undefined) return NextResponse.json({ error: "끝나는 날은 YYYY-MM-DD 형식입니다" }, { status: 400 });
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) {
    return NextResponse.json({ error: "끝나는 날이 이미 지났습니다" }, { status: 400 });
  }

  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 200) : null;
  const emails = splitEmails(body.emails);
  if (emails.length === 0) return NextResponse.json({ error: "이메일을 넣어 주세요" }, { status: 400 });
  if (emails.length > MAX_EMAILS_PER_REQUEST) {
    return NextResponse.json({ error: `한 번에 ${MAX_EMAILS_PER_REQUEST}명까지 넣을 수 있습니다` }, { status: 400 });
  }

  const results: GrantResult[] = [];
  for (const email of emails) {
    try {
      results.push(await grantCourseAccess({ email, courseSlug: course.slug, source, expiresAt, note }));
    } catch {
      results.push({ email, result: "error" });
    }
  }
  return NextResponse.json({ results });
}
