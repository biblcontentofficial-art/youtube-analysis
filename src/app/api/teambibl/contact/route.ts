/**
 * POST /api/teambibl/contact { phone }
 * 토스 카드 등록 화면으로 가기 전에 이용 안내를 받을 휴대폰 번호를 잠시 맡긴다(teambiblContact.ts, 30분).
 * 저장이 안 돼도 화면은 결제를 그대로 이어 간다.
 */
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { normalizePhone } from "@/lib/solapi";
import { holdPhone } from "@/lib/teambiblContact";
import { teambiblKakaoReady } from "@/lib/teambiblWelcome";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ message: "로그인이 필요합니다" }, { status: 401 });
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ message: "잘못된 요청" }, { status: 415 });
  }
  // 메시지 기능이 꺼져 있으면 번호를 받지 않는다(쓰지 않을 개인정보를 모으지 않는다)
  if (!teambiblKakaoReady()) return NextResponse.json({ ok: false });
  const body = (await req.json().catch(() => null)) as { phone?: unknown } | null;
  const phone = normalizePhone(body?.phone);
  if (!phone) return NextResponse.json({ message: "휴대폰 번호를 다시 확인해 주세요." }, { status: 400 });
  return NextResponse.json({ ok: await holdPhone(userId, phone) });
}
