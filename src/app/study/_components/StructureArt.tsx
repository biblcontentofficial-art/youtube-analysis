"use client";

/**
 * 글의 구조 그림(소유자 요청 2026-12-24 '이런 시각이 이 모양 하나가 아닐 거다, 진짜 글의 구조를 파악해서 그림까지 맞게').
 * 그림은 자료에 좌표로 들어 있다(04_스터디/그림/art.py 가 만든다). 회차마다 모양이 다르고, 여기서는 그리기만 한다.
 * 구간 하나가 버튼 하나다. 마우스를 올리거나, 키보드로 옮기거나, 누르면 그 구간이 켜진다.
 */
import { cx } from "@/components/ui/button";
import type { Drawing, DrawingEl } from "@/lib/studyScript";

/** past = 고른 구간보다 앞에서 이미 읽은 길. 선을 밝혀 어디까지 왔는지 보인다 */
function El({ e, on, past }: { e: DrawingEl; on: boolean; past?: boolean }) {
  if (e.k === "text")
    return (
      <text
        x={e.x}
        y={e.y}
        fontSize={e.s}
        fontWeight={e.w}
        textAnchor={e.a}
        className={cx("transition-colors", on ? (e.in ? "fill-accent-ink" : "fill-fg") : e.dim ? "fill-fg-3" : e.in ? "fill-fg" : "fill-fg-1")}
      >
        {e.t}
      </text>
    );
  if (e.k === "hit") return <path d={e.d} fill="transparent" />;
  if (e.k === "wire")
    return (
      <path
        d={e.d}
        fill="none"
        strokeWidth={e.sw ?? 1.5}
        strokeDasharray={e.dash ? "5 5" : undefined}
        strokeLinecap="round"
        className={cx("transition-colors", on ? "stroke-accent" : past ? "stroke-fg-1" : "stroke-line-control")}
      />
    );
  if (e.k === "dot") return <path d={e.d} className={cx("transition-colors", on ? "fill-accent" : past ? "fill-fg-1" : "fill-line-control")} />;
  return (
    <path
      d={e.d}
      strokeWidth={e.key && !on ? 2 : 1.25}
      strokeLinejoin="round"
      strokeDasharray={e.dash && !on ? "5 4" : undefined}
      className={cx(
        "transition-colors",
        on ? "fill-accent stroke-accent" : e.key ? "fill-surface-3 stroke-fg" : e.dash ? "fill-canvas stroke-line-control" : "fill-surface-2 stroke-line-strong",
      )}
    />
  );
}

export default function StructureArt({
  art,
  names,
  active,
  onPick,
  label,
  flow,
  className,
}: {
  art: Drawing;
  /** 구간 이름. 그림 요소의 p 가 이 순서다 */
  names: string[];
  active: number | null;
  onPick: (i: number) => void;
  label: string;
  /** 흐름 그림이면 고른 구간까지 온 길을 밝힌다 */
  flow?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox={`0 0 ${art.w} ${art.h}`} role="group" aria-label={label} className={cx("h-auto w-full select-none overflow-visible", className)}>
      <g aria-hidden="true">
        {art.els.map((e, k) => (e.p === undefined ? <El key={k} e={e} on={false} /> : null))}
      </g>
      {names.map((name, i) => {
        const on = i === active;
        return (
          <g
            key={i}
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={name}
            className="cursor-pointer outline-none focus-visible:[&>path]:stroke-fg"
            onPointerEnter={(ev) => {
              if (ev.pointerType === "mouse") onPick(i);
            }}
            onFocus={() => onPick(i)}
            onClick={() => onPick(i)}
            onKeyDown={(ev) => {
              if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                onPick(i);
              }
            }}
          >
            {art.els.map((e, k) => (e.p === i ? <El key={k} e={e} on={on} past={flow && active !== null && i < active} /> : null))}
          </g>
        );
      })}
    </svg>
  );
}
