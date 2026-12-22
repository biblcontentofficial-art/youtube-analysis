/**
 * 팀비블 구매 안내 메일 시험 발송(isAdmin 만).
 * POST /api/admin/teambibl/welcome-test  → 구매자가 받는 것과 똑같은 안내 메일을 지금 로그인한 관리자 자신의 이메일로 한 통 보낸다.
 * 실제 결제 없이 운영 환경의 안내문 설정(TEAMBIBL_WELCOME_TEXT)과 메일 발송을 확인하는 용도. 다른 주소로는 보내지 않는다.
 */
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/adminAuth";
import { sendTeambiblWelcome } from "@/lib/teambiblWelcome";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAdmin({ email: user.email, plan: user.plan })) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!user.email) return NextResponse.json({ error: "관리자 계정에 이메일이 없습니다" }, { status: 400 });

  const result = await sendTeambiblWelcome({ userId: user.id, email: user.email, orderId: "welcome-test", quiet: true });
  return NextResponse.json({ ok: result === "sent", result }, { status: result === "sent" ? 200 : 500 });
}
