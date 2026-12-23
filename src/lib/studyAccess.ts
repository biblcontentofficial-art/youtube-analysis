/**
 * 비블 스터디 열람 권한 (소유자 요청 2026-12-09).
 * - 썸네일 스터디: 로그인한 회원 누구나
 * - 원고 스터디: 유료 요금제 회원 · 팀비블 수강생 · 운영진
 *   (팀비블 멤버십 회원은 currentUser().plan 이 가장 높은 유료 요금제로 오므로 PAID_PLANS 에서 열린다, auth.ts getPlanAccess)
 * - 미감 스터디(2026-12-23 '팀비블 회원등급만 볼 수 있게'): 팀비블 멤버십 · 팀비블(team) 요금제 · 팀비블 수강생 · 운영진.
 *   다른 유료 요금제(starter·pro·business)에는 열지 않는다
 * 팀비블 수강생을 빼려면 getStudyAccess 의 isTeambiblMember 줄만 지운다.
 */
import "server-only";
import { currentUser, type AuthUser } from "@/lib/auth";
import { canModerateCommunity } from "@/lib/community";
import { getSupabase } from "@/lib/supabase";

/** 돈을 내는 요금제(stripe.ts PlanKey 에서 free·admin 을 뺀 것) */
const PAID_PLANS = ["starter", "pro", "business", "team"];

export interface StudyAccess {
  user: AuthUser | null;
  canScript: boolean;
  /** 미감 스터디(팀비블 등급만) */
  canAesthetic: boolean;
}

/** 팀비블 수강생 여부만 읽는다(getViewerMembership 은 점수를 다시 계산해 저장하므로 쓰지 않는다) */
async function isTeambiblMember(userId: string): Promise<boolean> {
  const db = getSupabase();
  if (!db) return false;
  try {
    const { data } = await db
      .from("community_member_grades")
      .select("is_teambibl")
      .eq("user_id", userId)
      .maybeSingle();
    return !!data?.is_teambibl;
  } catch {
    return false;
  }
}

export async function getStudyAccess(): Promise<StudyAccess> {
  const user = await currentUser();
  if (!user) return { user: null, canScript: false, canAesthetic: false };
  // user.plan 은 멤버십이면 가장 높은 유료 요금제로 바뀌어 오므로, 팀비블인지는 teambibl 과 sitePlan 으로 본다
  if (user.teambibl || user.sitePlan === "team" || canModerateCommunity(user)) return { user, canScript: true, canAesthetic: true };
  const member = await isTeambiblMember(user.id);
  return { user, canScript: member || PAID_PLANS.includes(user.plan), canAesthetic: member };
}
