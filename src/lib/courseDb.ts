/**
 * 강의실 DB 읽기·쓰기 (supabase/migrations/courses.sql, service role).
 * 영상 ID(course_lessons.youtube_video_id)는 getCourseVideoIds 한 곳에서만 읽는다. 목록·커리큘럼 함수는
 * '영상 있음' 여부만 돌려준다. getCourseVideoIds 는 courseAccess 로 권한을 확인한 뒤에만 부른다
 * (강의실 화면이 멤버에게만 강의 목록과 영상 ID 를 함께 내려 주고, 목록에서 누르면 그 자리에서 바로 재생한다).
 * 저장소가 공개라 영상 ID 는 코드에 두지 않는다(scripts/courses/import-lessons.mjs 가 DB 에 넣음).
 */
import "server-only";
import { cache } from "react";
import { getSupabase } from "@/lib/supabase";

/** 팀비블 VOD 91강(라이브클래스 클래스 284675에서 옮김, 2026-12-21) */
export const TEAMBIBL_COURSE_SLUG = "teambibl";

export type EnrollmentSource = "toss" | "admin" | "liveklass";
export type EnrollmentStatus = "active" | "refunded" | "revoked";

export interface CourseRow {
  slug: string;
  title: string;
  published: boolean;
  accessDays: number | null;
}

export interface LessonMeta {
  id: string;
  lessonNo: number;
  sectionId: string;
  weekNo: number;
  sort: number;
  title: string;
  durationSec: number | null;
  isPreview: boolean;
  /** 영상 ID 가 들어 있는지(값은 담지 않는다) */
  hasVideo: boolean;
}

export interface SectionWithLessons {
  id: string;
  weekNo: number;
  title: string;
  lessons: LessonMeta[];
}

export interface ProgressRow {
  lessonId: string;
  completedAt: string | null;
  lastPositionSec: number;
  updatedAt: string;
}

// ─── 강의·커리큘럼 ─────────────────────────────────────────────

/** 한 요청 안에서 메타데이터·페이지가 같이 불러도 한 번만 읽는다 */
export const getCourse = cache(async (slug: string): Promise<CourseRow | null> => {
  const db = getSupabase();
  if (!db) return null;
  const { data, error } = await db
    .from("courses")
    .select("slug, title, published, access_days")
    .eq("slug", slug)
    .maybeSingle();
  if (error || !data) return null;
  return { slug: data.slug, title: data.title, published: !!data.published, accessDays: data.access_days ?? null };
});

/** 주차별 강의 목록(주차 순 · 주차 안 순서). 영상 ID 는 담지 않는다 */
export const getCurriculum = cache(async (slug: string): Promise<SectionWithLessons[]> => {
  const db = getSupabase();
  if (!db) return [];
  const [secRes, lesRes] = await Promise.all([
    db.from("course_sections").select("id, week_no, title, sort").eq("course_slug", slug).order("sort").order("week_no"),
    db
      .from("course_lessons")
      .select("id, lesson_no, section_id, sort, title, duration_sec, is_preview, youtube_video_id")
      .eq("course_slug", slug)
      .order("lesson_no"),
  ]);
  if (secRes.error || lesRes.error || !secRes.data || !lesRes.data) return [];

  const sections = new Map<string, SectionWithLessons>(
    secRes.data.map((s) => [s.id as string, { id: s.id, weekNo: s.week_no, title: s.title, lessons: [] }]),
  );
  for (const l of lesRes.data) {
    const sec = sections.get(l.section_id);
    if (!sec) continue;
    sec.lessons.push({
      id: l.id,
      lessonNo: l.lesson_no,
      sectionId: l.section_id,
      weekNo: sec.weekNo,
      sort: l.sort,
      title: l.title,
      durationSec: l.duration_sec ?? null,
      isPreview: !!l.is_preview,
      hasVideo: !!l.youtube_video_id,
    });
  }
  const list = [...sections.values()];
  for (const s of list) s.lessons.sort((a, b) => a.sort - b.sort || a.lessonNo - b.lessonNo);
  return list.filter((s) => s.lessons.length > 0);
});

/** 강의 한 개가 속한 강의 slug·미리보기 여부(진도 저장 권한 확인용) */
export async function getLessonCourse(lessonId: string): Promise<{ courseSlug: string; isPreview: boolean } | null> {
  const db = getSupabase();
  if (!db || !isUuid(lessonId)) return null;
  const { data } = await db.from("course_lessons").select("course_slug, is_preview").eq("id", lessonId).maybeSingle();
  return data ? { courseSlug: data.course_slug, isPreview: !!data.is_preview } : null;
}

/**
 * 강의별 영상 ID(강의 id → 영상 ID). **권한 확인(courseAccess)을 통과한 뒤에만 부른다.**
 * 11자리 유튜브 ID 형식인 값만 담는다(형식이 틀리거나 비어 있으면 그 강의는 '준비 중').
 */
export async function getCourseVideoIds(slug: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const db = getSupabase();
  if (!db) return out;
  const { data, error } = await db.from("course_lessons").select("id, youtube_video_id").eq("course_slug", slug);
  if (error || !data) return out;
  for (const r of data) {
    const id = r.youtube_video_id;
    if (typeof id === "string" && /^[A-Za-z0-9_-]{11}$/.test(id)) out.set(r.id as string, id);
  }
  return out;
}

// ─── 진도 ─────────────────────────────────────────────────────

export async function getProgress(userId: string, lessonIds: string[]): Promise<Map<string, ProgressRow>> {
  const out = new Map<string, ProgressRow>();
  const db = getSupabase();
  if (!db || lessonIds.length === 0) return out;
  const { data } = await db
    .from("lesson_progress")
    .select("lesson_id, completed_at, last_position_sec, updated_at")
    .eq("user_id", userId)
    .in("lesson_id", lessonIds);
  for (const r of data ?? []) {
    out.set(r.lesson_id, {
      lessonId: r.lesson_id,
      completedAt: r.completed_at ?? null,
      lastPositionSec: r.last_position_sec ?? 0,
      updatedAt: r.updated_at,
    });
  }
  return out;
}

/** 강의를 열었다(이어서 보기 기준). 완료·위치는 그대로 둔다 */
export async function touchLesson(userId: string, lessonId: string): Promise<void> {
  const db = getSupabase();
  if (!db) return;
  await db
    .from("lesson_progress")
    .upsert({ user_id: userId, lesson_id: lessonId, updated_at: new Date().toISOString() }, { onConflict: "user_id,lesson_id" });
}

export async function saveLessonPosition(userId: string, lessonId: string, positionSec: number): Promise<void> {
  const db = getSupabase();
  if (!db) return;
  await db.from("lesson_progress").upsert(
    { user_id: userId, lesson_id: lessonId, last_position_sec: positionSec, updated_at: new Date().toISOString() },
    { onConflict: "user_id,lesson_id" },
  );
}

export async function setLessonCompleted(userId: string, lessonId: string, done: boolean): Promise<void> {
  const db = getSupabase();
  if (!db) return;
  const now = new Date().toISOString();
  const { error } = await db
    .from("lesson_progress")
    .upsert({ user_id: userId, lesson_id: lessonId, completed_at: done ? now : null, updated_at: now }, { onConflict: "user_id,lesson_id" });
  if (error) throw new Error(error.message);
}

// ─── 관리자: 수강 등록 ──────────────────────────────────────────

export interface AdminEnrollment {
  userId: string;
  email: string | null;
  status: EnrollmentStatus;
  source: EnrollmentSource;
  startsAt: string;
  expiresAt: string | null;
  note: string | null;
  updatedAt: string;
}

export interface AdminPending {
  email: string;
  source: "admin" | "liveklass";
  expiresAt: string | null;
  note: string | null;
  createdAt: string;
  claimedAt: string | null;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

/** 이메일로 회원 찾기(대소문자 무시 정확 일치) */
export async function findUserIdByEmail(email: string): Promise<string | null> {
  const db = getSupabase();
  if (!db) return null;
  // ilike 는 % _ 를 와일드카드로 읽으므로 이스케이프해 정확 일치로만 쓴다(communityDb.findProfileByEmail 과 같은 방식)
  const exact = normalizeEmail(email).replace(/[\\%_*]/g, "\\$&");
  const { data } = await db.from("profiles").select("id").ilike("email", exact).limit(2);
  // 같은 이메일 프로필이 둘 이상이면 고르지 않는다(관리자가 확인)
  return data && data.length === 1 ? (data[0].id as string) : null;
}

export type GrantResult = { email: string; result: "enrolled" | "pending" | "invalid" | "error" };

/**
 * 이메일로 VOD 열기. 가입한 회원이면 course_enrollments 에, 아직 없으면 course_pending_enrollments 에 넣는다
 * (첫 로그인 때 courseAccess 가 옮긴다). 같은 이메일을 다시 넣으면 기간·출처를 새 값으로 바꾼다(기간 연장).
 */
export async function grantCourseAccess(input: {
  email: string;
  courseSlug: string;
  source: "admin" | "liveklass";
  expiresAt: string | null;
  note: string | null;
}): Promise<GrantResult> {
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) return { email, result: "invalid" };
  const db = getSupabase();
  if (!db) return { email, result: "error" };
  const now = new Date().toISOString();

  const userId = await findUserIdByEmail(email);
  if (userId) {
    const { error } = await db.from("course_enrollments").upsert(
      {
        user_id: userId,
        course_slug: input.courseSlug,
        status: "active",
        source: input.source,
        starts_at: now,
        expires_at: input.expiresAt,
        note: input.note,
        updated_at: now,
      },
      { onConflict: "user_id,course_slug" },
    );
    if (error) return { email, result: "error" };
    // 같은 이메일의 옛 사전 등록이 남아 있으면 처리한 것으로 표시(나중에 옛 기간으로 덮지 않게)
    await db
      .from("course_pending_enrollments")
      .update({ claimed_at: now, claimed_user_id: userId })
      .eq("email", email)
      .eq("course_slug", input.courseSlug)
      .is("claimed_at", null);
    return { email, result: "enrolled" };
  }

  const { error } = await db.from("course_pending_enrollments").upsert(
    {
      email,
      course_slug: input.courseSlug,
      source: input.source,
      expires_at: input.expiresAt,
      note: input.note,
      claimed_at: null,
      claimed_user_id: null,
    },
    { onConflict: "email,course_slug" },
  );
  return { email, result: error ? "error" : "pending" };
}

/**
 * VOD 닫기: 수강 등록은 revoked 로(기록은 남김), 아직 옮기지 않은 사전 등록은 지운다.
 * userId 를 주면 그 회원의 등록을 바로 닫고(관리자 목록의 행), 없으면 이메일로 회원을 찾는다.
 */
export async function revokeCourseAccess(input: {
  email?: string | null;
  userId?: string | null;
  courseSlug: string;
}): Promise<{ enrollment: boolean; pending: boolean; error: boolean }> {
  const email = input.email ? normalizeEmail(input.email) : "";
  const db = getSupabase();
  const byUser = !!input.userId && isUuid(input.userId);
  if (!db || (!byUser && !isEmail(email))) return { enrollment: false, pending: false, error: true };
  let error = false;

  let enrollment = false;
  const userId = byUser ? (input.userId as string) : await findUserIdByEmail(email);
  if (userId) {
    const res = await db
      .from("course_enrollments")
      .update({ status: "revoked", updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("course_slug", input.courseSlug)
      .eq("status", "active")
      .select("id");
    if (res.error) error = true;
    enrollment = (res.data?.length ?? 0) > 0;
  }

  let pending = false;
  if (isEmail(email)) {
    const pend = await db
      .from("course_pending_enrollments")
      .delete()
      .eq("email", email)
      .eq("course_slug", input.courseSlug)
      .is("claimed_at", null)
      .select("id");
    if (pend.error) error = true;
    pending = (pend.data?.length ?? 0) > 0;
  }

  return { enrollment, pending, error };
}

export async function listCourseEnrollments(courseSlug: string): Promise<AdminEnrollment[]> {
  const db = getSupabase();
  if (!db) return [];
  const { data, error } = await db
    .from("course_enrollments")
    .select("user_id, status, source, starts_at, expires_at, note, updated_at")
    .eq("course_slug", courseSlug)
    .order("updated_at", { ascending: false })
    .limit(1000);
  if (error || !data) return [];
  const ids = [...new Set(data.map((r) => r.user_id as string))];
  const emails = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data: profiles } = await db.from("profiles").select("id, email").in("id", ids.slice(i, i + 200));
    for (const p of profiles ?? []) if (p.email) emails.set(p.id, p.email);
  }
  return data.map((r) => ({
    userId: r.user_id,
    email: emails.get(r.user_id) ?? null,
    status: r.status,
    source: r.source,
    startsAt: r.starts_at,
    expiresAt: r.expires_at ?? null,
    note: r.note ?? null,
    updatedAt: r.updated_at,
  }));
}

export async function listPendingEnrollments(courseSlug: string): Promise<AdminPending[]> {
  const db = getSupabase();
  if (!db) return [];
  const { data, error } = await db
    .from("course_pending_enrollments")
    .select("email, source, expires_at, note, created_at, claimed_at")
    .eq("course_slug", courseSlug)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (error || !data) return [];
  return data.map((r) => ({
    email: r.email,
    source: r.source,
    expiresAt: r.expires_at ?? null,
    note: r.note ?? null,
    createdAt: r.created_at,
    claimedAt: r.claimed_at ?? null,
  }));
}

/** 강의 수·영상 ID 가 들어간 강의 수(관리자 화면) */
export async function getCourseLessonStats(courseSlug: string): Promise<{ lessons: number; withVideo: number } | null> {
  const db = getSupabase();
  if (!db) return null;
  const { data, error } = await db.from("course_lessons").select("youtube_video_id").eq("course_slug", courseSlug);
  if (error || !data) return null;
  return { lessons: data.length, withVideo: data.filter((r) => !!r.youtube_video_id).length };
}

function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}
