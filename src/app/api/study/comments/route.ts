/** POST /api/study/comments { kind, no, content, parentId? } 콘텐츠 스터디 댓글·답글 작성(소유자 요청 2026-12-24). 삭제는 /api/community/comments/[id] */
import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { addStudyComment } from "@/lib/studyComments";
import { STUDY_KINDS, type StudyKind } from "@/lib/studyNew";

export async function POST(req: NextRequest) {
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ message: "잘못된 요청입니다." }, { status: 415 });
  }
  const { allowed } = await checkRateLimit(getClientIp(req), "community-comment", 60, 3600);
  if (!allowed) {
    return NextResponse.json({ message: "댓글 작성 횟수를 초과했습니다. 잠시 후 다시 시도해주세요." }, { status: 429 });
  }

  const body = (await req.json().catch(() => null)) as { kind?: unknown; no?: unknown; content?: unknown; parentId?: unknown } | null;
  if (!STUDY_KINDS.includes(body?.kind as StudyKind) || !Number.isInteger(body?.no)) {
    return NextResponse.json({ message: "잘못된 요청입니다." }, { status: 400 });
  }

  const result = await addStudyComment({
    kind: body!.kind as StudyKind,
    no: body!.no as number,
    content: body!.content,
    parentId: body!.parentId,
  });
  if (!("id" in result)) return NextResponse.json({ message: result.message }, { status: result.status });
  return NextResponse.json({ id: result.id }, { status: 201 });
}
