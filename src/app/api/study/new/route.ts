/**
 * 콘텐츠 스터디 새 게시물 표시(빨간 N, 소유자 요청 2026-12-22).
 * GET  /api/study/new              → { thumb: [9], script: [9], aesthetic: [1] } 아직 보지 않은 새 회차 번호
 * POST /api/study/new { kind, no } → 그 회차를 본 것으로 적고 남은 회차를 같은 모양으로 돌려준다
 * 읽지 못하면 503. 네비는 N 을 그리지 않는다. 사람마다 답이 달라 캐시하지 않는다.
 */
import { NextRequest, NextResponse } from "next/server";
import { STUDY_KINDS, type StudyKind } from "@/lib/studyNew";
import { getStudyUnseen } from "@/lib/studySeen";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

async function reply(mark?: Parameters<typeof getStudyUnseen>[0]) {
  try {
    return NextResponse.json(await getStudyUnseen(mark), { headers: NO_STORE });
  } catch (e) {
    console.warn("[study/new]", String(e));
    return NextResponse.json({ error: "확인하지 못했습니다" }, { status: 503, headers: NO_STORE });
  }
}

export async function GET() {
  return reply();
}

export async function POST(req: NextRequest) {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ error: "잘못된 요청" }, { status: 415 });
  }
  const body = (await req.json().catch(() => null)) as { kind?: unknown; no?: unknown } | null;
  const kind = body?.kind;
  const no = body?.no;
  if (!STUDY_KINDS.includes(kind as StudyKind) || !Number.isInteger(no)) {
    return NextResponse.json({ error: "잘못된 요청" }, { status: 400 });
  }
  return reply({ kind: kind as StudyKind, no: no as number });
}
