/**
 * 회원 본인의 팀비블 멤버십 해지·해지 취소
 * POST /api/teambibl/membership  { action: "cancel" | "resume" }
 *   cancel  다음 결제 없음, 이번 이용 기간 끝까지 VOD·컨설팅 유지 → { activeUntil }
 *   resume  해지했지만 기간이 남았을 때 자동 결제를 다시 켠다 → { nextBillingAt }
 * 사이트 요금제 구독 해지는 /api/cancel-subscription(따로).
 */
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { cancelMembership, resumeMembership } from "@/lib/teambiblBilling";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "로그인이 필요합니다" }, { status: 401 });
  // JSON 으로만 받는다(다른 사이트의 폼 전송을 막는다)
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ error: "잘못된 요청" }, { status: 415 });
  }
  let action: unknown;
  try {
    action = ((await req.json()) as { action?: unknown }).action;
  } catch {
    return NextResponse.json({ error: "잘못된 요청" }, { status: 400 });
  }

  if (action === "cancel") {
    const r = await cancelMembership(userId);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, activeUntil: r.activeUntil });
  }
  if (action === "resume") {
    const r = await resumeMembership(userId);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    return NextResponse.json({ ok: true, nextBillingAt: r.nextBillingAt });
  }
  return NextResponse.json({ error: "알 수 없는 요청" }, { status: 400 });
}
