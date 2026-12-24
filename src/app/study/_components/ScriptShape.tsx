"use client";

/**
 * 원고의 구조 모양(소유자 요청 2026-12-24 '시각화해서 모양을 만들고, 마우스를 가져다대면 인트로 · 본론 · 아웃트로에서
 * 어떤 얘기를 했는지 간단하게 잘 보이게').
 * - 위에서 아래로 인트로(좁아짐) → 본론(칸) → 아웃트로(넓어짐). 폭은 말의 넓이, 점선 칸은 질문, 흰 칸은 그 답.
 * - 마우스를 올리거나 키보드로 옮기거나 누르면 그 자리 이야기가 나온다. 1280 이상은 오른쪽 칸, 그 아래는 누른 모양 바로 밑.
 * - 지금 보는 회차의 자료만 props 로 받는다(studyScript 는 타입만 가져온다. 자료는 서버에만 있다).
 */
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cx } from "@/components/ui/button";
import type { ShapeBlock, ShapeCell, ShapeKind } from "@/lib/studyScript";

export interface ShapeItem extends ShapeBlock {
  /** 구간별 흐름의 자리 #flow-N */
  href: string;
  /** 본론 묶음의 기능 이름(전제, 예상 반론 …) */
  title?: string;
  /** '0:00~1:38 · 전체의 5%' */
  time: string;
}

/** 가장 구체적인 말의 폭(%). 인트로는 100에서 여기까지 좁아지고 아웃트로는 여기서 100까지 넓어진다 */
const NARROW = 72;
const WIDE = 90;
/** 화살표 · 마주 보는 칸의 비스듬한 깊이(칸 폭의 %) */
const CUT = 9;

const cellText = (c: ShapeCell) => (typeof c === "string" ? c : c.t);
const cellAs = (c: ShapeCell) => (typeof c === "string" ? "plain" : c.as);

type Points = [number, number][];

function rowPoints(kind: ShapeKind, i: number, n: number): Points {
  const first = i === 0;
  const last = i === n - 1;
  if (kind === "order" && n > 1)
    return [[0, 0], [last ? 100 : 100 - CUT, 0], ...(last ? [] : ([[100, 50]] as Points)), [last ? 100 : 100 - CUT, 100], [0, 100], ...(first ? [] : ([[CUT, 50]] as Points))];
  if (kind === "versus" && n > 1)
    return [[first ? 0 : CUT, 0], [100, 0], [last ? 100 : 100 - CUT, 100], [0, 100]];
  return [[0, 0], [100, 0], [100, 100], [0, 100]];
}

/** 도형 한 칸: 늘어나는 배경 도형 + 글자 */
function Cell({ cell, points, on, className, style }: { cell: ShapeCell; points: Points; on: boolean; className?: string; style?: CSSProperties }) {
  const as = cellAs(cell);
  return (
    <span className={cx("relative flex items-center justify-center text-center", className)} style={style}>
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <polygon
          points={points.map((p) => p.join(",")).join(" ")}
          vectorEffect="non-scaling-stroke"
          strokeWidth={1}
          strokeDasharray={as === "ask" ? "4 3" : undefined}
          className={cx(
            "transition-colors",
            as === "answer" ? "fill-accent stroke-accent" : as === "ask" ? (on ? "fill-surface-2 stroke-fg" : "fill-canvas stroke-line-control") : on ? "fill-surface-3 stroke-fg" : "fill-surface-2 stroke-line-strong",
          )}
        />
      </svg>
      <span
        className={cx(
          "relative break-keep text-caption leading-snug [overflow-wrap:anywhere] sm:text-body-sm sm:leading-snug",
          as === "answer" ? "font-bold text-accent-ink" : on ? "font-semibold text-fg" : "text-fg-1",
        )}
      >
        {cellText(cell)}
        {as === "ask" ? <span className="sr-only"> (질문)</span> : as === "answer" ? <span className="sr-only"> (이 원고의 답)</span> : null}
      </span>
    </span>
  );
}

/** 인트로 · 본론 묶음 · 아웃트로 하나의 도형 */
export function ShapeFigure({ kind, cells, wide, on = false, compact = false }: { kind: ShapeKind; cells: ShapeCell[]; wide?: boolean; on?: boolean; compact?: boolean }) {
  const n = cells.length;
  if (kind === "narrow" || kind === "widen") {
    const step = (100 - NARROW) / n;
    return (
      <span className="grid gap-1">
        {cells.map((c, i) => {
          // 위 · 아래 폭(%). 좁아지는 모양을 뒤집으면 넓어지는 모양
          const k = kind === "narrow" ? i : n - 1 - i;
          const big = 100 - step * k;
          const slant = (step / 2 / big) * 100;
          const points: Points = kind === "narrow" ? [[0, 0], [100, 0], [100 - slant, 100], [slant, 100]] : [[slant, 0], [100 - slant, 0], [100, 100], [0, 100]];
          return <Cell key={i} cell={c} points={points} on={on} className={cx("mx-auto px-[7%]", compact ? "min-h-7" : "min-h-11 py-2")} style={{ width: `${big}%` }} />;
        })}
      </span>
    );
  }
  const lean = kind === "order" || kind === "versus" ? CUT : 0;
  return (
    <span className="mx-auto flex" style={{ width: `${wide ? WIDE : NARROW}%` }}>
      {cells.map((c, i) => (
        <Cell
          key={i}
          cell={c}
          points={rowPoints(kind, i, n)}
          on={on}
          className={cx("min-w-0 flex-1", compact ? "min-h-9 px-1" : "min-h-16 py-3 sm:min-h-[4.5rem]", !compact && (lean && n > 1 ? "px-[3.5%]" : "px-1.5 sm:px-2.5"))}
          style={i ? { marginLeft: `calc(${-lean / n}% + 4px)` } : undefined}
        />
      ))}
    </span>
  );
}

/** 그 자리에서 한 이야기 */
function Detail({ it, className, action }: { it: ShapeItem; className?: string; action?: ReactNode }) {
  return (
    <div className={className}>
      <p className="tnum text-body-sm text-fg-3">
        <strong className="mr-2 font-semibold text-silver">
          {it.at}
          {it.title ? ` ${it.title}` : ""}
        </strong>
        {it.time}
      </p>
      <p className="mt-2.5 break-keep text-lead font-bold leading-normal text-fg xl:text-h4 xl:leading-normal">{it.say}</p>
      <ul className="mt-4 grid gap-1.5 text-body text-fg-1">
        {it.points.map((t) => (
          <li key={t} className="flex gap-3">
            <span aria-hidden="true" className="mt-[0.75em] size-1 shrink-0 rounded-full bg-fg-3" />
            <span className="min-w-0">{t}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 border-t border-line pt-4">
        <p className="text-body-sm font-semibold text-fg-3">글에서 하는 일</p>
        <p className="mt-1 text-ui text-fg-1">{it.job}</p>
      </div>
      {action}
    </div>
  );
}

export default function ScriptShape({ items }: { items: ShapeItem[] }) {
  const [active, setActive] = useState(0);
  const base = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  /** 좁은 화면: 위쪽 설명이 접히면서 누른 모양이 밀려 올라가지 않게 누르기 전 자리를 기억한다 */
  const hold = useRef<{ i: number; top: number } | null>(null);

  const pick = (i: number) => {
    if (i === active) return;
    const el = buttons.current[i];
    hold.current = el ? { i, top: el.getBoundingClientRect().top } : null;
    setActive(i);
  };
  useLayoutEffect(() => {
    const h = hold.current;
    hold.current = null;
    const el = h && buttons.current[h.i];
    if (!el) return;
    const moved = el.getBoundingClientRect().top - h.top;
    if (Math.abs(moved) > 1) window.scrollBy({ top: moved, behavior: "instant" });
  }, [active]);

  const now = items[active];
  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] xl:gap-10">
      {/* 브라우저의 자동 스크롤 보정은 끈다. 위 useLayoutEffect 와 겹치면 두 번 밀린다 */}
      <ol className="grid content-start gap-1 [overflow-anchor:none]">
        {items.map((it, i) => {
          const on = i === active;
          return (
            <li key={it.at}>
              <button
                ref={(el) => {
                  buttons.current[i] = el;
                }}
                type="button"
                aria-expanded={on}
                aria-controls={`${base}-${i}`}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") pick(i);
                }}
                onFocus={(e) => {
                  if (e.currentTarget.matches(":focus-visible")) pick(i);
                }}
                onClick={() => pick(i)}
                className="grid w-full items-center gap-x-4 gap-y-1.5 rounded-control py-1 text-left md:grid-cols-[6.5rem_minmax(0,1fr)]"
              >
                <span className="flex items-baseline gap-2 md:block">
                  <span className={cx("text-body-sm font-bold md:block md:text-ui", on ? "text-fg" : "text-fg-2")}>{it.at}</span>
                  {it.title ? <span className={cx("text-body-sm md:block", on ? "text-fg-1" : "text-fg-3")}>{it.title}</span> : null}
                </span>
                <ShapeFigure kind={it.kind} cells={it.cells} wide={it.wide} on={on} />
              </button>
              <div id={`${base}-${i}`} hidden={!on} className="xl:hidden">
                <Detail it={it} className="mb-5 mt-3 border-l-2 border-accent pl-5 md:ml-[7.5rem]" action={<FlowLink it={it} />} />
              </div>
            </li>
          );
        })}
      </ol>
      <div className="hidden xl:block">
        <div aria-live="polite" className="sticky top-[calc(var(--nav-h)+24px)] rounded-panel border border-line bg-surface p-7">
          <Detail it={now} action={<FlowLink it={now} />} />
        </div>
      </div>
    </div>
  );
}

function FlowLink({ it }: { it: ShapeItem }) {
  return (
    <a href={it.href} className="mt-4 inline-flex min-h-11 items-center text-body-sm font-semibold text-fg underline decoration-line-hover underline-offset-4 hover:decoration-accent">
      이 구간 문장 순서 보기
    </a>
  );
}
