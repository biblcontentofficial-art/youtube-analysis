"use client";

/**
 * 원고 스터디 목차. 1024 이상은 왼쪽에 붙어 다니는 세로 목록(side), 그 아래는 네비 밑에 붙는 가로 칩 줄(bar).
 * 이름과 시각만 받는다(본문 자료는 서버 컴포넌트에 남는다, src/lib/studyScript.ts).
 */
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/button";

export interface TocItem {
  id: string;
  label: string;
  /** 시작 시각 '1:38' */
  time?: string;
  /** 흐름 안의 묶음(인트로·본론 1…) */
  sub?: boolean;
}

/** 화면 위쪽 기준선을 지난 마지막 구역이 지금 보는 곳 */
function useCurrent(items: TocItem[]) {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const line = window.innerHeight * 0.35;
      let id: string | null = null;
      for (const it of items) {
        const el = document.getElementById(it.id);
        if (el && el.getBoundingClientRect().top <= line) id = it.id;
      }
      setCurrent(id);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [items]);
  return current;
}

export default function ScriptToc({ items, variant }: { items: TocItem[]; variant: "side" | "bar" }) {
  const current = useCurrent(items);
  const barRef = useRef<HTMLOListElement>(null);

  // 가로 줄에서는 지금 보는 칩이 늘 보이게 옆으로만 민다
  useEffect(() => {
    const bar = barRef.current;
    if (variant !== "bar" || !bar || !current) return;
    const chip = bar.querySelector<HTMLElement>(`a[href="#${current}"]`);
    if (chip) bar.scrollTo({ left: chip.offsetLeft - bar.clientWidth / 2 + chip.offsetWidth / 2 });
  }, [current, variant]);

  if (variant === "bar") {
    // sticky 가 흐름 구역 전체에서 붙어 있으려면 구역(section)의 바로 아래 자식이어야 한다. 다른 상자로 감싸지 않는다
    return (
      <nav aria-label="원고 흐름 목차" className="sticky top-[var(--nav-h)] z-30 -mx-6 mt-6 border-b border-line bg-canvas lg:hidden">
        <ol ref={barRef} className="relative flex gap-1.5 overflow-x-auto px-6 py-2 scrollbar-hide">
          {items.map((it) => (
            <li key={it.id} className="shrink-0">
              <a
                href={`#${it.id}`}
                aria-current={current === it.id ? "location" : undefined}
                className="inline-flex h-10 items-center rounded-control border border-line px-3 text-caption text-fg-2 aria-[current=location]:border-line-hover aria-[current=location]:bg-surface-3 aria-[current=location]:font-semibold aria-[current=location]:text-fg pointer-coarse:h-11"
              >
                {it.label}
              </a>
            </li>
          ))}
        </ol>
      </nav>
    );
  }

  return (
    <nav
      aria-label="원고 스터디 목차"
      className="sticky top-[calc(var(--nav-h)+24px)] hidden max-h-[calc(100vh-var(--nav-h)-48px)] self-start overflow-y-auto lg:block"
    >
      <ol className="border-l border-line">
        {items.map((it) => (
          <li key={it.id}>
            <a
              href={`#${it.id}`}
              aria-current={current === it.id ? "location" : undefined}
              className={cx(
                "-ml-px flex items-baseline justify-between gap-3 border-l-2 border-transparent py-2 pr-2 text-ui text-fg-3 transition-colors hover:text-fg aria-[current=location]:border-accent aria-[current=location]:font-semibold aria-[current=location]:text-fg",
                it.sub ? "pl-7" : "pl-4",
              )}
            >
              <span className="min-w-0">{it.label}</span>
              {it.time ? <span className="tnum shrink-0 text-caption text-fg-3">{it.time}</span> : null}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}
