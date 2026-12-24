"use client";

/**
 * 글의 구조 한 칸: 그림 → 이름 → 한 줄. 그림에서 고른 구간이 있으면 그 한 줄이 구간 설명으로 바뀐다.
 * 문장을 한자리에 겹쳐 두어 바뀌어도 칸 높이가 흔들리지 않는다.
 */
import { useState } from "react";
import Link from "next/link";
import { cx } from "@/components/ui/button";
import type { StructureCard } from "@/lib/studyScript";
import StructureArt from "./StructureArt";

export default function StructureCardView({ card }: { card: StructureCard }) {
  const [active, setActive] = useState<number | null>(null);
  return (
    <li
      className="flex flex-col rounded-panel border border-line bg-surface p-5 md:p-6"
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setActive(null);
      }}
    >
      <StructureArt
        art={card.art}
        names={card.parts.map((p) => `${p.name}. ${p.text}`)}
        active={active}
        onPick={setActive}
        label={`${card.name} 구조 그림`}
        className="mx-auto max-w-[24rem]"
      />
      <div className="mt-5 flex items-baseline justify-between gap-4">
        <h4 className="text-title text-fg">{card.name}</h4>
        {card.eps ? (
          <p className="flex shrink-0 gap-2 text-body-sm text-fg-3">
            원고
            {card.eps.map((no) => (
              <Link key={no} href={`/study/script?ep=${no}`} aria-label={`이 구조를 쓴 원고 ${no}회`} className="underline decoration-line-hover underline-offset-4 hover:text-fg">
                {no}회
              </Link>
            ))}
          </p>
        ) : null}
      </div>
      <div className="mt-2 grid text-body text-fg-1">
        <p className={cx("break-keep [grid-area:1/1]", active !== null && "invisible")}>{card.use}</p>
        {card.parts.map((p, i) => (
          <p key={p.name} className={cx("break-keep text-fg [grid-area:1/1]", i !== active && "invisible")} aria-hidden={i !== active}>
            {p.text}
          </p>
        ))}
      </div>
    </li>
  );
}
