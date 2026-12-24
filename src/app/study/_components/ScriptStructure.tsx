"use client";

/**
 * 원고 한 편의 구조: 그림 + 고른 구간의 설명 칸 하나.
 * 설명은 실제로 한 말 3~4개, 그 구간이 설득하는 방법, '내 원고라면' 한 줄이다
 * (소유자 요청 2026-12-24 '가져다 대면 나타나는 설명은 더 구체적으로'. 고른 구간 하나만 보이므로 화면 전체의 글은 늘지 않는다).
 * 넓은 화면에서는 글 길이가 달라도 흔들리지 않게 설명을 한자리에 겹쳐 두고 고른 것만 보인다.
 * 휴대폰과 태블릿에서는 설명이 화면 아래에 붙어 따라오고, 그림을 덜 가리게 높이를 정해 안에서 넘겨 읽는다.
 */
import { useRef, useState } from "react";
import { cx } from "@/components/ui/button";
import type { ScriptArt } from "@/lib/studyScript";
import StructureArt from "./StructureArt";

export default function ScriptStructure({ art, name }: { art: ScriptArt; name: string }) {
  const [active, setActive] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const pick = (i: number) => {
    setActive(i);
    panel.current?.scrollTo({ top: 0 });
  };
  const names = art.parts.map((p) => `${p.at} ${p.say}`);
  const shared = { names, active, onPick: pick, flow: true, label: `글의 구조 그림 ${name}` };
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start lg:gap-10">
      {/* 설명이 그림보다 길면 읽는 동안 그림이 화면에 남는다 */}
      <div className="lg:sticky lg:top-24">
        <StructureArt art={art.wide} {...shared} className="hidden md:block" />
        <StructureArt art={art.narrow} {...shared} className="mx-auto max-w-[26rem] md:hidden" />
      </div>
      <div
        ref={panel}
        className="sticky bottom-3 z-10 grid max-h-[44svh] overflow-y-auto overscroll-contain rounded-panel border border-line bg-surface p-4 md:p-6 lg:static lg:max-h-none lg:overflow-visible"
      >
        {art.parts.map((p, i) => (
          <div key={p.at} className={cx("flex flex-col [grid-area:1/1]", i !== active && "hidden lg:invisible lg:flex")} aria-hidden={i !== active}>
            <p className="tnum text-body-sm text-fg-3">
              <strong className="mr-2 font-semibold text-silver">{p.at}</strong>
              {p.time}
            </p>
            <p className="mt-2 break-keep text-h4 text-fg">{p.say}</p>
            <ul className="mt-3 space-y-2">
              {p.points.map((t) => (
                <li key={t} className="relative break-keep pl-4 text-ui text-fg-1 before:absolute before:left-0 before:top-[0.65em] before:size-1 before:rounded-full before:bg-fg-3">
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-5 border-t border-line pt-4">
              <p className="text-body-sm text-fg-3">설득하는 방법</p>
              <p className="mt-1 text-body font-semibold text-fg">{p.how.name}</p>
              <p className="mt-1 break-keep text-ui text-fg-1">{p.how.text}</p>
            </div>
            <div className="mt-auto pt-5">
              <div className="border-t border-line pt-4">
                <p className="break-keep text-body-sm text-fg-3">내 원고라면 · {art.topic}</p>
                <p className="mt-1 break-keep pr-14 text-body font-semibold text-fg md:pr-0">{p.mine}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
