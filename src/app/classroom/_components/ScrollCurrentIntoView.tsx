"use client";

/**
 * 사이드바 커리큘럼(91강)이 넘칠 때 지금 강의가 보이게 사이드바 안만 스크롤한다(페이지는 움직이지 않음).
 * 사이드바가 스크롤되지 않는 좁은 화면에서는 아무것도 하지 않는다.
 */
import { useEffect } from "react";

export default function ScrollCurrentIntoView({ containerId }: { containerId: string }) {
  useEffect(() => {
    const box = document.getElementById(containerId);
    const item = box?.querySelector<HTMLElement>("[data-current-lesson]");
    if (!box || !item || box.scrollHeight <= box.clientHeight) return;
    const top =
      item.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.clientHeight / 2 + item.offsetHeight / 2;
    box.scrollTop = Math.max(0, top);
  }, [containerId]);
  return null;
}
