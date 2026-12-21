/**
 * 강의실 열람 권한 (소유자 결정 2026-12-21: 팀비블 = 월 490,000원 컨설팅 멤버십, VOD 는 이용 기간 동안).
 *
 * VOD 가 열리는 경우(하나라도 맞으면):
 *   (가) course_enrollments 에 active 이고 시작했고 만료 안 된 행(라이브클래스 기존 수강생 source=liveklass 기한 없음 · 관리자 등록)
 *   (나) 팀비블 강의면 teambibl_memberships 가 active·canceled 이고 current_period_end 가 아직 안 지남
 *        (해지해도 이번 기간 끝까지 본다), 또는 past_due 이고 기간 끝 + 3일 안(갱신 결제를 다시 시도하는 동안).
 *        판정은 src/lib/teambibl.ts membershipOpensVod 하나로 결제 쪽과 맞춘다
 *   (다) 관리자(adminAuth.isAdmin)
 * 로그인한 회원 이메일로 사전 등록(course_pending_enrollments)이 있으면 그 자리에서 수강 등록으로 옮긴다.
 * DB 를 못 읽으면 닫는다(실패 시 열지 않음).
 */
import "server-only";
import { cache } from "react";
import { currentUser, type AuthUser } from "@/lib/auth";
import { isAdmin } from "@/lib/adminAuth";
import { getSupabase } from "@/lib/supabase";
import { createSupabaseServer } from "@/lib/supabase/server";
import { TEAMBIBL_COURSE_SLUG, normalizeEmail, type EnrollmentSource, type EnrollmentStatus } from "@/lib/courseDb";
import { membershipOpensVod } from "@/lib/teambibl";

export type AccessVia = "enrollment" | "membership" | "admin";

export interface CourseAccess {
  user: AuthUser | null;
  isAdmin: boolean;
  /** VOD 를 볼 수 있는지 */
  allowed: boolean;
  /** 무엇으로 열렸는지(닫혔으면 null) */
  via: AccessVia | null;
  /** 이 강의의 수강 등록 행(지났거나 취소된 것도). 화면에 기간·끝난 이유를 보여 줄 때 쓴다 */
  enrollment: { status: EnrollmentStatus; source: EnrollmentSource; startsAt: string; expiresAt: string | null; valid: boolean } | null;
  /** 팀비블 멤버십 행(팀비블 강의일 때만) */
  membership: { status: string; currentPeriodEnd: string | null; valid: boolean } | null;
}

const CLOSED = { allowed: false, via: null, enrollment: null, membership: null } as const;

function isFuture(iso: string | null | undefined, now: number): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && t > now;
}

/** 로그인 이메일이 확인된 계정인지(카카오·구글이 확인한 이메일). 사전 등록을 옮길 때만 본다 */
async function hasConfirmedEmail(): Promise<boolean> {
  try {
    const supabase = await createSupabaseServer();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return !!user?.email_confirmed_at;
  } catch {
    return false;
  }
}

/**
 * 사전 등록 옮기기. 같은 이메일(소문자)의 아직 옮기지 않은 행을 course_enrollments 로.
 * 이미 더 긴(또는 기한 없는) active 등록이 있으면 그대로 두고 표시만 한다. 실패해도 화면은 그린다.
 */
async function claimPendingEnrollments(user: AuthUser): Promise<void> {
  const db = getSupabase();
  if (!db || !user.email) return;
  const email = normalizeEmail(user.email);
  const { data: pending, error } = await db
    .from("course_pending_enrollments")
    .select("id, course_slug, source, expires_at, note")
    .eq("email", email)
    .is("claimed_at", null);
  if (error || !pending || pending.length === 0) return;
  // 남의 이메일로 가입해 가로채지 않게, 확인된 이메일일 때만 옮긴다
  if (!(await hasConfirmedEmail())) return;

  const now = new Date().toISOString();
  for (const p of pending) {
    const { data: existing } = await db
      .from("course_enrollments")
      .select("status, expires_at")
      .eq("user_id", user.id)
      .eq("course_slug", p.course_slug)
      .maybeSingle();
    const keepExisting =
      existing?.status === "active" &&
      (existing.expires_at === null ||
        (p.expires_at !== null && new Date(existing.expires_at).getTime() >= new Date(p.expires_at).getTime()));
    if (!keepExisting) {
      const { error: upErr } = await db.from("course_enrollments").upsert(
        {
          user_id: user.id,
          course_slug: p.course_slug,
          status: "active",
          source: p.source,
          starts_at: now,
          expires_at: p.expires_at,
          note: p.note,
          updated_at: now,
        },
        { onConflict: "user_id,course_slug" },
      );
      if (upErr) continue; // 다음 방문 때 다시 시도
    }
    await db
      .from("course_pending_enrollments")
      .update({ claimed_at: now, claimed_user_id: user.id })
      .eq("id", p.id)
      .is("claimed_at", null);
  }
}

async function readEnrollment(userId: string, courseSlug: string, now: number): Promise<CourseAccess["enrollment"]> {
  const db = getSupabase();
  if (!db) return null;
  const { data, error } = await db
    .from("course_enrollments")
    .select("status, source, starts_at, expires_at")
    .eq("user_id", userId)
    .eq("course_slug", courseSlug)
    .maybeSingle();
  if (error || !data) return null;
  const started = new Date(data.starts_at).getTime() <= now;
  const notExpired = data.expires_at === null || isFuture(data.expires_at, now);
  return {
    status: data.status,
    source: data.source,
    startsAt: data.starts_at,
    expiresAt: data.expires_at ?? null,
    valid: data.status === "active" && started && notExpired,
  };
}

async function readMembership(userId: string, now: number): Promise<CourseAccess["membership"]> {
  const db = getSupabase();
  if (!db) return null;
  const { data, error } = await db
    .from("teambibl_memberships")
    .select("status, current_period_end")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return {
    status: data.status,
    currentPeriodEnd: data.current_period_end ?? null,
    // 판정은 결제 쪽과 같은 함수 하나(src/lib/teambibl.ts): active·canceled 는 기간 끝까지, past_due 는 다시 청구하는 3일 동안
    valid: membershipOpensVod(data, now),
  };
}

/**
 * 로그인 사용자·관리자 여부·이 강의 VOD 를 열지. 한 요청 안에서는 한 번만 계산한다.
 * user 가 null 이면 로그인 안 함.
 */
export const getCourseAccess = cache(async (courseSlug: string): Promise<CourseAccess> => {
  const user = await currentUser();
  if (!user) return { user: null, isAdmin: false, ...CLOSED };
  const admin = isAdmin({ email: user.email, plan: user.plan });

  try {
    await claimPendingEnrollments(user);
  } catch {
    // 옮기기 실패는 다음 방문 때 다시 한다
  }

  const now = Date.now();
  const [enrollment, membership] = await Promise.all([
    readEnrollment(user.id, courseSlug, now).catch(() => null),
    courseSlug === TEAMBIBL_COURSE_SLUG ? readMembership(user.id, now).catch(() => null) : Promise.resolve(null),
  ]);

  const via: AccessVia | null = enrollment?.valid
    ? "enrollment"
    : membership?.valid
      ? "membership"
      : admin
        ? "admin"
        : null;

  return { user, isAdmin: admin, allowed: via !== null, via, enrollment, membership };
});

/**
 * 이 강의를 재생·진도 저장해도 되는지. 팀비블 멤버만(소유자 요청 2026-12-21: 강의실은 멤버만),
 * 그래서 미리보기 강의(course_lessons.is_preview)도 멤버가 아니면 열지 않는다.
 */
export function canWatchLesson(access: CourseAccess): boolean {
  return !!access.user && access.allowed;
}
