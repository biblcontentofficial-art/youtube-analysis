/**
 * 원고 스터디 한 회차(유료 회원 전용). 내용 요약이 아니라 흐름을 본다:
 * 영상 구성(인트로·본론·아웃트로) → 구간 길이 띠 → 구성별 구간 흐름 → 본론 한 장의 순서 → 끝까지 보게 하는 장치 → 내 대본에 옮기는 틀.
 * 2026-12-09 소유자 요청: 개조식 · 인트로/본론/아웃트로로 나눠 각 구간이 어디에 속하는지 보이게.
 * 서버 컴포넌트로만 그린다(자료가 브라우저 묶음에 들어가지 않게, src/lib/studyScript.ts).
 */
import { SectionHeader } from "@/components/ui/section-header";
import { cx } from "@/components/ui/button";
import type { ScriptBeat, ScriptMove, ScriptPart, ScriptStudy } from "@/lib/studyScript";
import EpisodeList, { type EpisodeListItem } from "./EpisodeList";

const two = (n: number) => String(n).padStart(2, "0");
const pct = (sec: number, total: number) => Math.round((sec / total) * 100);
const mmss = (sec: number) => `${Math.floor(sec / 60)}분 ${two(sec % 60)}초`;

/** 큰 구성별 띠 색(모노크롬: 인트로 흰 · 본론 회색 두 단 · 아웃트로 실버) */
const PART_TONE: Record<ScriptPart, string> = {
  인트로: "bg-fg text-canvas",
  본론: "",
  아웃트로: "bg-silver text-canvas",
};

interface BeatGroup {
  part: ScriptPart | null;
  items: { b: ScriptBeat; i: number }[];
  sec: number;
  start: string;
  end: string;
}

/** 이어진 같은 part 끼리 묶는다. part 가 없는 옛 자료는 묶음 하나(머리글 없음) */
function groupBeats(beats: ScriptBeat[], duration: string): BeatGroup[] {
  const groups: BeatGroup[] = [];
  beats.forEach((b, i) => {
    const part = b.part ?? null;
    const last = groups[groups.length - 1];
    if (last && last.part === part) {
      last.items.push({ b, i });
      last.sec += b.sec;
    } else {
      groups.push({ part, items: [{ b, i }], sec: b.sec, start: b.start, end: duration });
    }
  });
  groups.forEach((g, k) => {
    if (groups[k + 1]) g.end = groups[k + 1].start;
  });
  return groups;
}

const moveFn = (m: ScriptMove) => (typeof m === "string" ? null : m.fn);
const moveText = (m: ScriptMove) => (typeof m === "string" ? m : m.text);

/** 이어진 같은 역할은 하나로: 사례 → 사례 → 근거 = 사례 → 근거 */
function fnChain(moves: ScriptMove[]): string[] {
  const out: string[] = [];
  for (const m of moves) {
    const f = moveFn(m);
    if (f && out[out.length - 1] !== f) out.push(f);
  }
  return out;
}

/** 역할 순서 칩: 공감 → 근거 → … */
function FlowChain({ items, className }: { items: string[]; className?: string }) {
  if (!items.length) return null;
  return (
    <ol className={cx("flex flex-wrap items-center gap-x-1 gap-y-1.5", className)}>
      {items.map((f, k) => (
        <li key={k} className="flex items-center gap-1">
          {k > 0 ? (
            <span aria-hidden="true" className="text-micro text-fg-3">
              →
            </span>
          ) : null}
          <span className="inline-flex items-center rounded-md border border-line-strong px-1.5 py-0.5 text-micro font-semibold text-fg-1">{f}</span>
        </li>
      ))}
    </ol>
  );
}

/** 전개 방식 태그(흰 글자 테두리) */
function DevTags({ items, className }: { items?: string[]; className?: string }) {
  if (!items?.length) return null;
  return (
    <p className={cx("flex flex-wrap items-center gap-1.5", className)}>
      <span className="text-micro text-fg-3">전개 방식</span>
      {items.map((d) => (
        <span key={d} className="inline-flex items-center rounded-full border border-fg-3 px-2 py-0.5 text-micro font-semibold text-fg">
          {d}
        </span>
      ))}
    </p>
  );
}

interface SectionGroup {
  name: string | null;
  items: { b: ScriptBeat; i: number }[];
  sec: number;
  start: string;
  end: string;
}

/** 묶음 안에서 이어진 같은 section 끼리 다시 묶는다 */
function groupSections(g: BeatGroup): SectionGroup[] {
  const out: SectionGroup[] = [];
  g.items.forEach((it) => {
    const name = it.b.section ?? null;
    const last = out[out.length - 1];
    if (last && last.name === name) {
      last.items.push(it);
      last.sec += it.b.sec;
    } else {
      out.push({ name, items: [it], sec: it.b.sec, start: it.b.start, end: g.end });
    }
  });
  out.forEach((x, k) => {
    if (out[k + 1]) x.end = out[k + 1].start;
  });
  return out;
}

const TAG = "inline-flex shrink-0 items-center rounded-md border border-line-strong px-1.5 py-0.5 text-micro text-fg-2";

export default function ScriptStudyView({
  study,
  image,
  list,
}: {
  study: ScriptStudy;
  /** 같은 회차 썸네일(public/study/NNN.jpg) */
  image?: string;
  list: EpisodeListItem[];
}) {
  const { video: v, beats, total } = study;
  const groups = groupBeats(beats, v.duration);
  const hasParts = groups.every((g) => g.part !== null);
  const summaryOf = (part: ScriptPart | null) => study.parts?.find((x) => x.name === part)?.summary;
  const flowOf = (part: ScriptPart | null) => study.parts?.find((x) => x.name === part)?.flow ?? [];
  const sectionOf = (name: string | null) => (name ? study.sections?.find((x) => x.name === name) : undefined);
  return (
    <main id="main" className="mx-auto max-w-wide px-6 pb-24 lg:px-8">
      <section aria-labelledby="script-video" className="grid gap-8 py-8 md:py-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-10">
        {image ? (
          <figure className="relative self-start overflow-hidden rounded-panel border border-line bg-surface-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image} alt="" width={1280} height={720} className="h-auto w-full" />
          </figure>
        ) : null}
        <div className="min-w-0">
          <p className="tnum text-caption text-fg-3">
            {study.no}회 · {study.date}
          </p>
          <h2 id="script-video" className="mt-2 text-title text-fg">
            {v.title}
          </h2>
          <p className="tnum mt-2 text-body-sm text-fg-3">
            {v.channel} · {v.duration} · 조회수 {v.views}
            {v.length ? ` · ${v.length}` : ""}
          </p>
          {study.note ? <p className="mt-4 text-body-sm text-fg-3">{study.note}</p> : null}
        </div>
      </section>

      {study.structure?.length ? (
        <section aria-labelledby="script-structure" className="pt-8 md:pt-12">
          <SectionHeader caption="어떻게 짠 글인가" label="STRUCTURE" />
          <h2 id="script-structure" className="text-h3 text-fg md:text-h2">
            이 원고의 구조
          </h2>
          <dl className="mt-8 divide-y divide-line border-y border-line">
            {study.structure.map((row) => (
              <div key={row.label} className="grid gap-3 py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8">
                <dt>
                  <span className="block text-caption text-fg-3">{row.label}</span>
                  <span className="mt-1 block text-h4 text-fg">{row.value}</span>
                </dt>
                <dd>
                  <ul className="grid gap-1.5 text-body-sm text-fg-2">
                    {row.points.map((pt, k) => (
                      <li key={k} className="flex gap-2.5">
                        <span aria-hidden="true" className="mt-[0.55em] size-1 shrink-0 rounded-full bg-fg-3" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <section aria-labelledby="script-flow" className="pt-16 md:pt-24">
        <SectionHeader caption="이번 원고의 흐름" label="FLOW" />
        <h2 id="script-flow" className="text-h3 text-fg md:text-h2">
          {study.name}
        </h2>
        <p className="mt-4 max-w-reading text-body text-fg-2 md:text-lead">{study.lead}</p>

        {hasParts ? (
          <ol className="mt-8 grid gap-3 md:grid-cols-3">
            {groups.map((g) => (
              <li key={g.part} className="rounded-card border border-line bg-surface p-5">
                <p className="flex items-center gap-2">
                  <span aria-hidden="true" className={cx("size-2.5 rounded-full", g.part === "본론" ? "bg-surface-3 ring-1 ring-line-strong" : PART_TONE[g.part!])} />
                  <span className="text-ui font-bold text-fg">{g.part}</span>
                </p>
                <p className="tnum mt-1.5 text-caption text-fg-3">
                  {g.start}~{g.end} · 전체의 {pct(g.sec, total)}% · 구간 {g.items.length}개
                </p>
                {summaryOf(g.part) ? <p className="mt-3 text-body-sm text-fg-2">{summaryOf(g.part)}</p> : null}
                <FlowChain items={flowOf(g.part)} className="mt-3" />
              </li>
            ))}
          </ol>
        ) : null}

        {/* 구간 길이 띠: 폭이 곧 시간 비율. 위 줄은 인트로·본론·아웃트로 범위 */}
        <div className="mt-8" role="img" aria-label={`구간 ${beats.length}개의 길이 비율. 아래 목록과 같은 순서입니다.`}>
          {hasParts ? (
            <div className="mb-1.5 hidden gap-px text-micro font-semibold text-fg-2 sm:flex">
              {groups.map((g) => (
                <div key={g.part} style={{ flexGrow: g.sec, flexBasis: 0 }} className="min-w-0 truncate border-l border-line-strong pl-1.5 first:border-l-0 first:pl-0">
                  {g.part}
                </div>
              ))}
            </div>
          ) : null}
          <div className="flex h-11 overflow-hidden rounded-control border border-line">
            {beats.map((b, i) => (
              <div
                key={b.start}
                style={{ flexGrow: b.sec, flexBasis: 0 }}
                className={cx(
                  "tnum flex min-w-0 items-center justify-center border-l border-canvas text-micro font-bold first:border-l-0",
                  b.part && b.part !== "본론" ? PART_TONE[b.part] : i % 2 === 0 ? "bg-surface-3 text-fg" : "bg-surface-2 text-fg-2",
                )}
              >
                {i + 1}
              </div>
            ))}
          </div>
          <div className="tnum mt-2 flex justify-between text-micro text-fg-3">
            <span>0:00</span>
            <span>{v.duration}</span>
          </div>
        </div>

        <div className="mt-8 grid gap-6">
          {groups.map((g, gi) => (
            <div key={g.part ?? gi}>
              {g.part ? (
                <h3 className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="text-h4 text-fg">{g.part}</span>
                  <span className="tnum text-caption text-fg-3">
                    {g.start}~{g.end} · 전체의 {pct(g.sec, total)}%
                  </span>
                </h3>
              ) : null}
              <div className="grid gap-5">
                {groupSections(g).map((sg, si) => {
                  const meta = sectionOf(sg.name);
                  const first = sg.items[0].i + 1;
                  const last = sg.items[sg.items.length - 1].i + 1;
                  return (
                    <div key={sg.name ?? si}>
                      {meta ? (
                        <div className="mb-3 rounded-card border border-line-strong bg-surface-2 px-5 py-4 md:px-6">
                          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <span className="text-ui font-bold text-fg">
                              {meta.name} · {meta.title}
                            </span>
                            <span className="tnum text-caption text-fg-3">
                              구간 {first === last ? two(first) : `${two(first)}~${two(last)}`} · {sg.start}~{sg.end} · 전체의 {pct(sg.sec, total)}%
                            </span>
                          </p>
                          <p className="mt-1.5 text-body-sm text-fg-2">{meta.summary}</p>
                          {meta.flow?.length ? <FlowChain items={meta.flow} className="mt-3" /> : null}
                          <DevTags items={meta.dev} className="mt-2.5" />
                        </div>
                      ) : null}
                      <ol className="overflow-hidden rounded-panel border border-line bg-surface">
                        {sg.items.map(({ b, i }) => {
                          const chain = fnChain(b.moves);
                          return (
                            <li
                              key={b.start}
                              className="grid gap-4 border-b border-line-soft px-5 py-5 last:border-b-0 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8 md:px-6 md:py-6"
                            >
                              <div>
                                <p className="tnum text-caption text-fg-3">
                                  <span className="font-bold text-fg">{two(i + 1)}</span> · {b.start}부터 {mmss(b.sec)} · 전체의 {pct(b.sec, total)}%
                                </p>
                                <h4 className="mt-1.5 text-h4 text-fg">{b.name}</h4>
                                <p className="mt-1 text-body-sm font-semibold text-fg-1">{b.role}</p>
                                <DevTags items={b.dev} className="mt-3" />
                                {chain.length ? (
                                  <div className="mt-3">
                                    <p className="text-micro text-fg-3">문장 역할 순서</p>
                                    <FlowChain items={chain} className="mt-1.5" />
                                  </div>
                                ) : null}
                              </div>
                              <ul className="grid gap-2 self-center text-body-sm text-fg-2">
                                {b.moves.map((m, k) => {
                                  const fn = moveFn(m);
                                  return (
                                    <li key={k} className="flex gap-3">
                                      {fn ? (
                                        <span className="mt-px inline-flex h-fit w-[5.5rem] shrink-0 justify-center rounded-md bg-surface-3 px-1.5 py-0.5 text-micro font-semibold text-fg">
                                          {fn}
                                        </span>
                                      ) : (
                                        <span aria-hidden="true" className="mt-[0.55em] size-1 shrink-0 rounded-full bg-fg-3" />
                                      )}
                                      <span>{moveText(m)}</span>
                                    </li>
                                  );
                                })}
                              </ul>
                            </li>
                          );
                        })}
                      </ol>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="script-loop" className="pt-16 md:pt-24">
        <SectionHeader caption="되풀이되는 단위" label="LOOP" />
        <h2 id="script-loop" className="text-h3 text-fg md:text-h2">
          {study.loop.title}
        </h2>
        <p className="mt-4 max-w-reading text-body text-fg-2">{study.loop.desc}</p>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {study.loop.steps.map((s, i) => (
            <li key={s.label} className="rounded-card border border-line bg-surface p-5">
              <p className="tnum text-h4 text-fg-3">{two(i + 1)}</p>
              <h3 className="mt-3 text-ui font-bold text-fg">{s.label}</h3>
              <p className="mt-1.5 text-body-sm text-fg-2">{s.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="script-devices" className="pt-16 md:pt-24">
        <SectionHeader caption="흐름을 끌고 가는 것" label="DEVICES" />
        <h2 id="script-devices" className="text-h3 text-fg md:text-h2">
          끝까지 보게 하는 장치
        </h2>
        <dl className="mt-8 divide-y divide-line border-y border-line">
          {study.devices.map((d) => (
            <div key={d.name} className="grid gap-2 py-5 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8">
              <dt className="text-ui font-bold text-fg">{d.name}</dt>
              <dd className="text-body-sm text-fg-2">
                {d.points?.length ? (
                  <ul className="grid gap-1">
                    {d.points.map((pt, k) => (
                      <li key={k} className="flex gap-2.5">
                        <span aria-hidden="true" className="mt-[0.55em] size-1 shrink-0 rounded-full bg-fg-3" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  d.desc
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="script-frame" className="pt-16 md:pt-24">
        <SectionHeader caption="내 주제로 바꿔 쓰기" label="FRAME" />
        <h2 id="script-frame" className="text-h3 text-fg md:text-h2">
          {study.frame.title}
        </h2>
        <p className="mt-4 max-w-reading text-body text-fg-2">{study.frame.desc}</p>
        <ol className="mt-8 overflow-hidden rounded-panel border border-line bg-surface">
          {study.frame.rows.map((r, i) => (
            <li
              key={r.label}
              className="grid gap-3 border-b border-line-soft px-5 py-5 last:border-b-0 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8 md:px-6"
            >
              <h3 className="text-ui font-bold text-fg">
                <span className="tnum mr-2 text-fg-3">{two(i + 1)}</span>
                {r.label}
              </h3>
              <ul className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
                {r.slots.map((s, k) => (
                  <li key={k} className="flex items-center gap-1.5">
                    {k > 0 ? (
                      <span aria-hidden="true" className="text-fg-3">
                        →
                      </span>
                    ) : null}
                    <span className={TAG}>{s}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>

        {study.frame.apply ? (
          <div className="mt-10 rounded-panel border border-line-hover bg-surface-2 p-6 md:p-8">
            <p className="text-caption text-fg-3">{study.frame.apply.title}</p>
            <h3 className="mt-1 text-h4 text-fg">{study.frame.apply.topic}</h3>
            <dl className="mt-5 divide-y divide-line">
              {study.frame.apply.rows.map((r) => (
                <div key={r.label} className="grid gap-1 py-3 md:grid-cols-[8rem_minmax(0,1fr)] md:gap-6">
                  <dt className="text-body-sm font-semibold text-fg">{r.label}</dt>
                  <dd className="text-body-sm text-fg-2">{r.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : null}
      </section>

      {list.length > 1 ? (
        <section aria-labelledby="script-episodes" className="pt-16 md:pt-24">
          <SectionHeader caption={`지금까지 ${list.length}회`} label="EPISODES" />
          <h2 id="script-episodes" className="mb-6 text-h3 text-fg md:text-h2">
            전체 회차
          </h2>
          <EpisodeList basePath="/study/script" current={study.no} items={list} />
        </section>
      ) : null}
    </main>
  );
}
