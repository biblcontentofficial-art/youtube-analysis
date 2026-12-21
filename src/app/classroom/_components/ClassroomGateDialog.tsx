"use client";

/**
 * 전역 네비 '팀비블 강의실' 안내 창(소유자 요청 2026-12-21: 강의실은 팀비블 멤버만, 멤버가 아닌 회원이 누르면 1:1 유튜브 컨설팅으로 안내).
 * SiteNav 가 '멤버가 아님'을 확인한 로그인 회원에게만 그린다. 문구는 강의실 잠김 안내(AccessGate)와 같은 gateCopy.
 * 셸은 R05 dialog.tsx(네이티브 <dialog> showModal: dialog 역할·aria-modal, 포커스 가둠·복귀, Esc·바깥 클릭으로 닫기).
 * 근거: DESIGN.md 6.11 대화상자 · 6.4 실버 라벨 · 6.5 흰 주 버튼 하나(창 안 흰 면 하나)
 */
import Link from "next/link";
import { useId } from "react";
import { buttonClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { CLASSROOM_GATE, GATE_LABEL_CLASS } from "./gateCopy";

export default function ClassroomGateDialog({
  open,
  onClose,
  email,
}: {
  open: boolean;
  onClose: () => void;
  /** 지금 로그인한 이메일(라이브클래스 수강생이 다른 계정으로 들어왔는지 알아보게) */
  email: string | null;
}) {
  const titleId = useId();
  const descId = useId();
  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} describedBy={descId} className="sm:max-w-md sm:p-8">
      <p lang="en" className={GATE_LABEL_CLASS}>
        {CLASSROOM_GATE.label}
      </p>
      <h2 id={titleId} className="mt-3 text-h4 text-fg">
        {CLASSROOM_GATE.title}
      </h2>
      <p id={descId} className="mt-3 text-body-sm text-fg-2">
        {CLASSROOM_GATE.body}
      </p>
      <div className="mt-5 border-t border-line pt-4 text-caption text-fg-3">
        <p>{CLASSROOM_GATE.liveklassNote}</p>
        {email && (
          <p className="mt-2">
            {CLASSROOM_GATE.emailPrefix} <span className="font-semibold text-fg-2 wrap-anywhere">{email}</span>
          </p>
        )}
      </div>
      <div className="mt-6 flex flex-col gap-2">
        <Link
          href={CLASSROOM_GATE.ctaHref}
          prefetch={false}
          data-autofocus
          onClick={onClose}
          className={buttonClass({ size: "lg", block: true })}
        >
          {CLASSROOM_GATE.ctaLabel}
        </Link>
        <button type="button" onClick={onClose} className={buttonClass({ variant: "secondary", block: true })}>
          {CLASSROOM_GATE.closeLabel}
        </button>
      </div>
    </Dialog>
  );
}
