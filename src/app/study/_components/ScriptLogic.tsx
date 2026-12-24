/**
 * 이 원고가 어떤 구조로 설득하는지: 답의 위치(두괄식 · 양괄식 · 중괄식 · 미괄식)와 설득 방식(변증법, 귀납법, 문답법 …).
 * 소유자 요청 2026-12-24 '시각적인 것만 남기고 다 날리면 어떡하나. 두괄식인지 미괄식인지, 변증법인지 써 달라'.
 * 글은 자료(04_스터디/그림/texts.py)에 있고, 여기서는 이름 뜻 한마디와 시간 막대만 더한다.
 */
import { cx } from "@/components/ui/button";
import type { ScriptArt } from "@/lib/studyScript";

const MEANING = { 두괄식: "답을 맨 앞에", 양괄식: "답을 앞과 뒤에", 중괄식: "답을 중간에", 미괄식: "답을 맨 뒤에" } as const;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** 영상 길이 위에 질문(빈 점)과 답(찬 점)을 찍은 막대. 시각은 서로 겹치면 앞의 것만 적는다 */
function AnswerBar({ claim }: { claim: ScriptArt["claim"] }) {
  const { ask, marks, total } = claim;
  const points = [...(ask === undefined ? [] : [{ at: ask, answer: false }]), ...marks.map((at) => ({ at, answer: true }))].map((p) => ({ ...p, x: (p.at / total) * 100 }));
  const shown = points.reduce<number[]>((list, p, i) => (list.length === 0 || p.x - points[list[list.length - 1]].x >= 11 ? [...list, i] : list), []);
  return (
    <div className="mt-5">
      <div role="img" aria-label={`${ask === undefined ? "" : `질문 ${clock(ask)}, `}답 ${marks.map(clock).join(", ")}, 영상 길이 ${clock(total)}`} className="px-1.5">
        <div className="relative h-3">
          <div className="absolute inset-x-0 top-1/2 h-px bg-line-hover" />
          {points.map((p) => (
            <span
              key={p.at}
              className={cx("absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-fg ring-2 ring-canvas", p.answer ? "bg-fg" : "bg-canvas")}
              style={{ left: `${p.x}%` }}
            />
          ))}
        </div>
        <div className="tnum relative mt-1.5 h-5 text-caption text-fg-2">
          {shown.map((i) => (
            <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `clamp(0.75rem, ${points[i].x}%, calc(100% - 1rem))` }}>
              {clock(points[i].at)}
            </span>
          ))}
        </div>
      </div>
      <p aria-hidden="true" className="tnum mt-1.5 flex gap-4 text-caption text-fg-3">
        {ask === undefined ? null : (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full border border-fg-2" />
            질문
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-fg-2" />답
        </span>
        <span className="ml-auto">영상 길이 {clock(total)}</span>
      </p>
    </div>
  );
}

export default function ScriptLogic({ art }: { art: ScriptArt }) {
  const { claim, way } = art;
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-14">
      <div>
        <p className="text-body-sm text-fg-3">답의 위치</p>
        <h3 className="mt-1 flex flex-wrap items-baseline gap-x-3 text-title text-fg">
          {claim.place}
          <span className="text-body font-normal text-fg-3">{MEANING[claim.place]}</span>
        </h3>
        <p className="mt-2.5 break-keep text-body text-fg-1">{claim.text}</p>
        <AnswerBar claim={claim} />
      </div>
      <div>
        <p className="text-body-sm text-fg-3">설득 방식</p>
        <h3 className="mt-1 text-title text-fg">{way.name}</h3>
        <p className="mt-2.5 max-w-reading break-keep text-body text-fg-1">{way.text}</p>
        <ol className={cx("mt-5 grid gap-x-5 gap-y-4", way.steps.length === 4 ? "sm:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-3")}>
          {way.steps.map((s) => (
            <li key={s.name} className="border-t border-line-strong pt-3">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <strong className="text-lead font-bold text-fg">{s.name}</strong>
                <span className="text-body-sm text-fg-3">{s.at}</span>
              </p>
              <p className="mt-1 break-keep text-ui text-fg-1">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
