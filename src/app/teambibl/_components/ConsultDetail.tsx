"use client";

/**
 * 1:1 유튜브 컨설팅 상세 본문 (소유자 확정 2026-12-01, 시안 B 3차 · 피드백 35건 반영)
 * - 원본 시안: docs/consult-detail/consult-full.html → consultContent.ts 로 변환(CSS 는 .cd 아래로만, keyframes 는 cd- 접두)
 * - 모션(숫자 올라가기·막대·스튜디오 클릭 흐름·캡처 스크롤 등)은 시안 스크립트를 그대로 한 번 실행한다
 * - '5기 사전예약하기' 버튼(data-reserve)은 같은 페이지 사전예약 팝업(Reserve.tsx)을 연다
 */
import { useEffect, useRef } from "react";
import { CONSULT_CSS, CONSULT_HTML, CONSULT_JS } from "./consultContent";

const OPEN_EVENT = "teambibl-reserve:open";

export default function ConsultDetail() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "1";
    try {
      // 시안 스크립트: 문서 전체에서 id 로 요소를 찾는다(이 페이지에는 이 본문 하나뿐)
      new Function(CONSULT_JS)();
    } catch (e) {
      console.error("[consult] 모션 초기화 실패", e);
    }
    const onClick = (e: MouseEvent) => {
      const t = (e.target as HTMLElement).closest("[data-reserve]");
      if (t) window.dispatchEvent(new Event(OPEN_EVENT));
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, []);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CONSULT_CSS }} />
      <div ref={ref} className="cd" dangerouslySetInnerHTML={{ __html: CONSULT_HTML }} />
    </>
  );
}
