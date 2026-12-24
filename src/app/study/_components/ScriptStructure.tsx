"use client";

/**
 * 원고 한 편의 구조: 그림 + 고른 구간의 설명 칸 하나. 설명은 두 문장과 '내 원고라면' 한 줄만 둔다
 * (소유자 요청 2026-12-24 '텍스트 양이 너무 많음, 글 구조 시각화된 것만 보이면 됨').
 * 구간마다 글 길이가 달라도 화면이 흔들리지 않게, 설명을 한자리에 겹쳐 두고 고른 것만 보인다.
 */
import { useState } from "react";
import { cx } from "@/components/ui/button";
import type { ScriptArt } from "@/lib/studyScript";
import StructureArt from "./StructureArt";

export default function ScriptStructure({ art, name }: { art: ScriptArt; name: string }) {
  const [active, setActive] = useState(0);
  const names = art.parts.map((p) => `${p.at} ${p.say}`);
  const shared = { names, active, onPick: setActive, label: `글의 구조 그림 ${name}` };
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
      <div>
        <StructureArt art={art.wide} {...shared} className="hidden md:block" />
        <StructureArt art={art.narrow} {...shared} className="mx-auto max-w-[26rem] md:hidden" />
      </div>
      <div className="grid rounded-panel border border-line bg-surface p-6 md:p-7">
        {art.parts.map((p, i) => (
          <div key={p.at} className={cx("flex flex-col [grid-area:1/1]", i !== active && "invisible")} aria-hidden={i !== active}>
            <p className="tnum text-body-sm text-fg-3">
              <strong className="mr-2 font-semibold text-silver">{p.at}</strong>
              {p.time}
            </p>
            <p className="mt-3 break-keep text-h4 text-fg">{p.say}</p>
            <p className="mt-2 break-keep text-body text-fg-1">{p.more}</p>
            <div className="mt-auto pt-6">
              <div className="border-t border-line pt-4">
                <p className="text-body-sm text-fg-3">내 원고라면 · {art.topic}</p>
                <p className="mt-1.5 break-keep text-body font-semibold text-fg">{p.mine}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
