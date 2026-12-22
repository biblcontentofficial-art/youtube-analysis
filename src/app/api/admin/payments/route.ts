/**
 * GET /api/admin/payments
 * 최근 결제 내역(관리자 전용). 사이트 요금제와 팀비블 멤버십 결제를 한 목록으로, 최신순 50건.
 * 대시보드 개요의 '최근 결제'가 읽는다. 읽기만 한다(환불은 회원별 결제 이력·/admin/courses 에서).
 * 카드 정보·결제 키·PG 원문(raw)은 내려 주지 않는다.
 */
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/adminAuth";
import { getSupabase } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export type AdminRecentPayment = {
  id: string;
  userId: string;
  email: string | null;
  plan: string;
  amount: number;
  status: string;
  paidAt: string;
};

const LIMIT = 50;
// profiles.id 는 UUID. 예전 결제에 남은 다른 형식의 회원 ID 를 같이 넣으면 조회 전체가 실패한다
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdmin({ email: user.email ?? "", plan: user.plan })) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = getSupabase();
  if (!db) return NextResponse.json({ error: "DB not configured" }, { status: 500 });

  const { data, error } = await db
    .from("payments")
    .select("id, user_id, plan, amount, status, paid_at")
    .order("paid_at", { ascending: false })
    .limit(LIMIT);
  if (error) {
    console.error("Admin payments query error:", error);
    return NextResponse.json({ error: "Failed to fetch payments" }, { status: 500 });
  }

  const rows = data ?? [];
  const ids = Array.from(new Set<string>(rows.map((r) => String(r.user_id)))).filter((id) => UUID.test(id));
  const emails: Record<string, string> = {};
  if (ids.length > 0) {
    const { data: profiles, error: profileError } = await db.from("profiles").select("id, email").in("id", ids);
    if (profileError) console.error("Admin payments profiles query error:", profileError);
    for (const p of profiles ?? []) if (p.email) emails[String(p.id)] = String(p.email);
  }

  const payments: AdminRecentPayment[] = rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    email: emails[String(r.user_id)] ?? null,
    plan: String(r.plan ?? ""),
    amount: Number(r.amount) || 0,
    status: String(r.status ?? ""),
    paidAt: String(r.paid_at ?? ""),
  }));

  return NextResponse.json({ payments }, { headers: { "Cache-Control": "no-store, max-age=0" } });
}
