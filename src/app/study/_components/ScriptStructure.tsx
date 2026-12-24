"use client";

/**
 * 원고 한 편의 구조: 그림 + 고른 구간의 설명 칸 하나. 설명은 두 문장과 '내 원고라면' 한 줄만 둔다
 * (소유자 요청 2026-12-24 '텍스트 양이 너무 많음, 글 구조 시각화된 것만 보이면 됨').
 * 넓은 화면에서는 글 길이가 달라도 흔들리지 않게 설명을 한자리에 겹쳐 두고 고른 것만 보인다.
 * 휴대폰에서는 그림을 덜 가리게 고른 설명만큼만 자리를 쓴다.
 */
import { useState } from "react";
import { cx } from "@/components/ui/button";
import type { ScriptArt } from "@/lib/studyScript";
import StructureArt from "./StructureArt";

export default function ScriptStructure({ art, name }: { art: ScriptArt; name: string }) {
  const [active, setActive] = useState(0);
  const names = art.parts.map((p) => `${p.at} ${p.say}`);
  const shared = { names, active, onPick: setActive, flow: true, label: `글의 구조 그림 ${name}` };
  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
      <div>
        <StructureArt art={art.wide} {...shared} className="hidden md:block" />
        <StructureArt art={art.narrow} {...shared} className="mx-auto max-w-[26rem] md:hidden" />
      </div>
      {/* 휴대폰에서는 그림이 길어서, 누른 구간의 설명이 화면 아래에 붙어 따라온다 */}
      <div className="sticky bottom-3 z-10 grid rounded-panel border border-line bg-surface p-4 md:p-6 lg:static lg:p-7">
        {art.parts.map((p, i) => (
          <div key={p.at} className={cx("flex flex-col [grid-area:1/1]", i !== active && "hidden lg:invisible lg:flex")} aria-hidden={i !== active}>
            <p className="tnum text-body-sm text-fg-3">
              <strong className="mr-2 font-semibold text-silver">{p.at}</strong>
              {p.time}
            </p>
            <p className="mt-2 break-keep text-title text-fg lg:mt-3 lg:text-h4">{p.say}</p>
            <p className="mt-1.5 break-keep text-body text-fg-1 lg:mt-2">{p.more}</p>
            <div className="mt-auto pt-3 lg:pt-6">
              <div className="border-t border-line pt-3 lg:pt-4">
                <p className="text-body-sm text-fg-3">내 원고라면 · {art.topic}</p>
                <p className="mt-1.5 break-keep pr-14 text-body font-semibold text-fg md:pr-0">{p.mine}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
