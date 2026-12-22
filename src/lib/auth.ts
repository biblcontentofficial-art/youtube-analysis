/**
 * Supabase Auth 헬퍼
 * Clerk의 auth(), currentUser(), clerkClient().users.updateUser() 를 대체
 */
import { createSupabaseServer } from "@/lib/supabase/server";
import { cache } from "react";
import { getSupabase } from "@/lib/supabase";
import { membershipOpensVod, planWithTeambibl } from "@/lib/teambibl";

/**
 * Supabase Auth 서버에 확인한 로그인 사용자. 한 화면을 그리는 동안(서버 컴포넌트 렌더 한 번)에는 한 번만 확인한다.
 * auth()·currentUser()·사용량 조회가 각자 getUser() 를 불러 화면 하나에 Auth 왕복(서울↔싱가포르)이 2~4번
 * 겹치던 것을 하나로 줄인다(2026-12-22 실측: 결제·마이페이지·강의실). API 라우트에서는 React cache 가 묶지 않아 전과 같다.
 */
export const getVerifiedUser = cache(async () => {
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
});

// ─── 서버 컴포넌트 / API 라우트에서 사용자 ID 가져오기 ───────────────
export async function auth(): Promise<{ userId: string | null }> {
  try {
    const user = await getVerifiedUser();
    return { userId: user?.id ?? null };
  } catch {
    return { userId: null };
  }
}

// ─── 현재 로그인 사용자 전체 정보 ───────────────────────────────────
export interface AuthUser {
  id: string;
  email: string;
  firstName: string | null;
  imageUrl: string | null;
  /** 기능을 열 때 쓰는 요금제(getPlanAccess). 팀비블 멤버면 가장 높은 유료 요금제 */
  plan: string;
  /** profiles.plan 그대로(사이트 요금제 결제·구독 표시용) */
  sitePlan: string;
  /** 팀비블 멤버십이 지금 유효한지 */
  teambibl: boolean;
}

export const currentUser = cache(async (): Promise<AuthUser | null> => {
  try {
    const user = await getVerifiedUser();
    if (!user) return null;

    // 요금제 판정(profiles.plan + 팀비블 멤버십)
    const access = await getPlanAccess(user.id);

    return {
      id: user.id,
      email: user.email ?? "",
      firstName: user.user_metadata?.full_name?.split(" ")[0] ??
                 user.user_metadata?.name?.split(" ")[0] ?? null,
      imageUrl: user.user_metadata?.avatar_url ??
                user.user_metadata?.picture ?? null,
      plan: access.plan,
      sitePlan: access.sitePlan,
      teambibl: access.teambibl,
    };
  } catch {
    return null;
  }
})

// ─── 사용자 플랜 조회 ─────────────────────────────────────────────
export interface PlanAccess {
  /** 기능을 열 때 쓰는 요금제 */
  plan: string;
  /** profiles.plan 그대로 */
  sitePlan: string;
  /** 팀비블 멤버십이 지금 유효한지 */
  teambibl: boolean;
}

/**
 * 요금제를 정하는 한 곳. 검색 횟수(searchLimit·channelLimit)·AI 한도(aiLimit)·브레이크아웃·관심 목록·
 * 원고 스터디(studyAccess)·관리자 여부까지 모두 currentUser().plan 이나 getUserPlan(userId) 으로 여기를 거친다.
 *
 * 팀비블 멤버십(teambibl_memberships)이 유효하면(membershipOpensVod, 강의실과 같은 규칙) 가장 높은 유료 요금제로 본다
 * (소유자 요청 2026-12-21: 멤버십이면 트렌드 서치·콘텐츠 스터디·강의듣기 모두). profiles.plan·subscriptions 는
 * 바꾸지 않는다. 사이트 요금제 결제 크론(/api/cron/billing)이 그 표로 카드를 청구하기 때문이다.
 * 멤버십 표를 못 읽으면(마이그레이션 전 등) 사이트 요금제 그대로.
 */
export const getPlanAccess = cache(async (userId: string): Promise<PlanAccess> => {
  const [sitePlan, teambibl] = await Promise.all([getSitePlan(userId), hasValidTeambibl(userId)]);
  return { plan: planWithTeambibl(sitePlan, teambibl), sitePlan, teambibl };
});

/** 기능을 열 때 쓰는 요금제(getPlanAccess 의 plan). API 라우트가 서버에서 요금제를 정할 때 쓴다 */
export async function getUserPlan(userId: string): Promise<string> {
  return (await getPlanAccess(userId)).plan;
}

/** profiles.plan 그대로. 사이트 요금제 결제·구독 표시에만 쓴다(기능 판정은 getUserPlan) */
export async function getSitePlan(userId: string): Promise<string> {
  const db = getSupabase();
  if (!db) return "free";

  try {
    const { data } = await db
      .from("profiles")
      .select("plan")
      .eq("id", userId)
      .single();
    return data?.plan ?? "free";
  } catch {
    return "free";
  }
}

/** 팀비블 멤버십이 지금 유효한지. 못 읽으면 false */
async function hasValidTeambibl(userId: string): Promise<boolean> {
  const db = getSupabase();
  if (!db) return false;
  try {
    const { data, error } = await db
      .from("teambibl_memberships")
      .select("status, current_period_end")
      .eq("user_id", userId)
      .maybeSingle();
    if (error || !data) return false;
    return membershipOpensVod(data);
  } catch {
    return false;
  }
}

// ─── 사용자 플랜 업데이트 (결제 후 호출) ──────────────────────────
export async function updateUserPlan(userId: string, plan: string): Promise<void> {
  const db = getSupabase();
  if (!db) return;

  await db
    .from("profiles")
    .upsert(
      { id: userId, plan, updated_at: new Date().toISOString() },
      { onConflict: "id" }
    );
}

// ─── 사용자 삭제 ─────────────────────────────────────────────────
export async function deleteAuthUser(userId: string): Promise<void> {
  const db = getSupabase();
  if (!db) return;

  // Supabase Admin API로 auth 유저 삭제
  await db.auth.admin.deleteUser(userId);
}

// ─── 이메일로 기존 유저 데이터 마이그레이션 ───────────────────────
export async function migrateExistingUser(newUserId: string, email: string): Promise<void> {
  const db = getSupabase();
  if (!db) return;

  // profiles에 이미 존재하면 스킵
  const { data: existing } = await db
    .from("profiles")
    .select("id")
    .eq("id", newUserId)
    .single();
  if (existing) return;

  // 이메일로 기존 subscriptions 데이터 찾기 (Clerk user_id로 저장된)
  // user_email_map 테이블에서 old_user_id 조회
  const { data: mapping } = await db
    .from("user_email_map")
    .select("old_user_id")
    .eq("email", email)
    .single();

  const oldUserId = mapping?.old_user_id;
  let plan = "free";

  if (oldUserId) {
    // 기존 subscription에서 plan 가져오기
    const { data: sub } = await db
      .from("subscriptions")
      .select("plan, status")
      .eq("user_id", oldUserId)
      .eq("status", "active")
      .single();

    if (sub?.plan) {
      plan = sub.plan;
    }

    // 모든 테이블의 user_id를 새 ID로 업데이트
    const tables = [
      "subscriptions",
      "payments",
      "search_history",
      "saved_videos",
      "threads_connections",
      "saved_threads",
    ];

    for (const table of tables) {
      await db.from(table).update({ user_id: newUserId }).eq("user_id", oldUserId);
    }

    // 매핑 테이블 업데이트
    await db
      .from("user_email_map")
      .update({ new_user_id: newUserId, migrated_at: new Date().toISOString() })
      .eq("email", email);
  }

  // profiles 생성
  await db.from("profiles").upsert({
    id: newUserId,
    email,
    plan,
    clerk_user_id: oldUserId ?? null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }, { onConflict: "id" });
}
