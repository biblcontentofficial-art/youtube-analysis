"use client";

import { useEffect } from "react";
import type { StudyKind } from "@/lib/studyNew";
import { markStudySeen, useStudyUnseen } from "./studyNewStore";

/**
 * 새 게시물 표시(소유자 요청 2026-12-22, DESIGN 3.4 예외): 빨간 동그라미 안 흰 N. 커뮤니티 NewBadge 와 같은 모양.
 * 보이는 N 은 aria-hidden, 스크린 리더에는 '새 게시물'.
 */
export function NewDot({ className = "" }: { className?: string }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={`${className} inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-owner-red text-[10px] font-bold leading-none text-fg`}
      >
        N
      </span>
      <span className="sr-only"> 새 게시물</span>
    </>
  );
}

/** 아직 보지 않은 새 회차가 있을 때만 그린다. no 를 주면 그 회차만 본다 */
export default function StudyNewBadge({ kind, no, className }: { kind: StudyKind; no?: number; className?: string }) {
  const unseen = useStudyUnseen()[kind];
  return (no === undefined ? unseen.length > 0 : unseen.includes(no)) ? <NewDot className={className} /> : null;
}

/** 회차 화면이 실제로 열렸을 때 본 것으로 적는다(미리 받기로는 실행되지 않는다) */
export function MarkStudySeen({ kind, no }: { kind: StudyKind; no: number }) {
  useEffect(() => {
    void markStudySeen(kind, no);
  }, [kind, no]);
  return null;
}
