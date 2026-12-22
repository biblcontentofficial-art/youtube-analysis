import { currentUser } from "@/lib/auth";
import { NextResponse } from "next/server";

import { isAdmin } from "@/lib/adminAuth";
import { getSupabase } from "@/lib/supabase";

// 항상 최신 회원 수를 반환하도록 캐시 비활성화
export const dynamic = "force-dynamic";
export const revalidate = 0;

export type AdminUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  plan: string;
  createdAt: number;
  lastActiveAt: number | null;
  migrated?: boolean; // true = Production Clerk 가입 완료, false = 아직 Dev 상태
  avatarUrl: string | null;
  /**
   * 팀비블 멤버십(월 정기결제, teambibl_memberships). 멤버십 결제는 profiles.plan 을 바꾸지 않아
   * plan 만 보면 Free 로 보인다. 대시보드가 유료 회원·매출·결제 이력에 함께 넣도록 여기서 같이 내려 준다.
   * 멤버십이 없거나 표를 못 읽으면 null.
   */
  teambibl: { status: string; amount: number; currentPeriodEnd: string | null } | null;
};

export async function GET() {
  // Check if the requesting user is an admin
  const user = await currentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const email = user.email ?? "";
  if (!isAdmin({ email, plan: user.plan })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const db = getSupabase();
    if (!db) return NextResponse.json({ error: "DB not configured" }, { status: 500 });

    // 전체 회원을 페이지네이션으로 모두 가져온다 (Supabase 단일 응답 상한 회피)
    const PAGE = 1000;
    const profiles: Record<string, unknown>[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data: chunk, error: dbError } = await db
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false })
        .range(from, from + PAGE - 1);

      if (dbError) {
        console.error("Profiles query error:", dbError);
        return NextResponse.json({ error: "Failed to fetch users" }, { status: 500 });
      }
      if (!chunk || chunk.length === 0) break;
      profiles.push(...(chunk as Record<string, unknown>[]));
      if (chunk.length < PAGE) break;
    }

    // Supabase Auth에서 사용자 메타데이터(프로필 사진) 가져오기
    const avatarMap: Record<string, string | null> = {};
    try {
      const { data: authData } = await db.auth.admin.listUsers({ perPage: 1000 });
      if (authData?.users) {
        for (const au of authData.users) {
          const meta = au.user_metadata as Record<string, unknown> | undefined;
          avatarMap[au.id] = (meta?.avatar_url as string) ?? (meta?.picture as string) ?? (meta?.profile_image as string) ?? null;
        }
      }
    } catch (e) {
      console.error("Failed to fetch auth users for avatars:", e);
    }

    // 팀비블 멤버십(월 정기결제) 회원. 표를 못 읽어도 회원 목록은 그대로 내려 준다
    const teambiblMap: Record<string, { status: string; amount: number; currentPeriodEnd: string | null }> = {};
    try {
      const { data: memberships, error: membershipError } = await db
        .from("teambibl_memberships")
        .select("user_id, status, amount, current_period_end")
        .limit(1000);
      if (membershipError) {
        console.error("Teambibl memberships query error:", membershipError);
      } else {
        for (const m of memberships ?? []) {
          teambiblMap[m.user_id as string] = {
            status: String(m.status ?? ""),
            amount: Number(m.amount) || 0,
            currentPeriodEnd: (m.current_period_end as string | null) ?? null,
          };
        }
      }
    } catch (e) {
      console.error("Failed to fetch teambibl memberships:", e);
    }

    const users: AdminUser[] = (profiles ?? []).map((p: Record<string, unknown>) => ({
      id: p.id as string,
      email: (p.email as string) ?? "",
      firstName: (p.first_name as string | null) ?? null,
      lastName: (p.last_name as string | null) ?? null,
      plan: (p.plan as string) ?? "free",
      createdAt: p.created_at ? new Date(p.created_at as string).getTime() : 0,
      lastActiveAt: p.last_sign_in_at ? new Date(p.last_sign_in_at as string).getTime() : null,
      migrated: true,
      avatarUrl: avatarMap[p.id as string] ?? null,
      teambibl: teambiblMap[p.id as string] ?? null,
    }));

    return NextResponse.json(
      { users, total: users.length },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    console.error("Admin users error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
