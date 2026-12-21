/**
 * 관리자 강의 수강 화면·API 공용: 관리자 확인, 입력 읽기, 목록 묶기. 서버 전용.
 */
import "server-only";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/adminAuth";
import {
  getCourse,
  getCourseLessonStats,
  listCourseEnrollments,
  listPendingEnrollments,
  type AdminEnrollment,
  type AdminPending,
  type CourseRow,
} from "@/lib/courseDb";

export const MAX_EMAILS_PER_REQUEST = 500;

/** 관리자면 사용자, 아니면 null(401/403 구분: user 없음 = 401) */
export async function requireAdmin(): Promise<{ ok: true } | { ok: false; status: 401 | 403 }> {
  const user = await currentUser();
  if (!user) return { ok: false, status: 401 };
  if (!isAdmin({ email: user.email, plan: user.plan })) return { ok: false, status: 403 };
  return { ok: true };
}

export interface CourseAdminData {
  course: CourseRow;
  stats: { lessons: number; withVideo: number } | null;
  enrollments: AdminEnrollment[];
  pending: AdminPending[];
}

export async function loadCourseAdminData(slug: string): Promise<CourseAdminData | null> {
  const course = await getCourse(slug);
  if (!course) return null;
  const [stats, enrollments, pending] = await Promise.all([
    getCourseLessonStats(slug),
    listCourseEnrollments(slug),
    listPendingEnrollments(slug),
  ]);
  return { course, stats, enrollments, pending };
}

/** 입력 이메일 묶음: 쉼표·공백·줄바꿈으로 나눠 소문자로, 같은 것은 한 번 */
export function splitEmails(input: unknown): string[] {
  const raw = Array.isArray(input) ? input.join("\n") : typeof input === "string" ? input : "";
  return [...new Set(raw.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
}

/** 'YYYY-MM-DD' → 그날 한국 시간 23:59:59 의 ISO. 빈 값은 null(기한 없음), 형식이 틀리면 undefined */
export function parseEndDate(input: unknown): string | null | undefined {
  if (input === null || input === undefined || input === "") return null;
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return undefined;
  const d = new Date(`${input}T23:59:59+09:00`);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}
