/**
 * 원고 스터디 한 회차(유료 회원 전용). 내용 요약이 아니라 흐름을 본다:
 * 흐름 한눈에(구간 길이 띠) → 구간별 흐름 → 본론 한 장의 순서 → 끝까지 보게 하는 장치 → 내 대본에 옮기는 틀.
 * 서버 컴포넌트로만 그린다(자료가 브라우저 묶음에 들어가지 않게, src/lib/studyScript.ts).
 */
import { SectionHeader } from "@/components/ui/section-header";
import { cx } from "@/components/ui/button";
import type { ScriptStudy } from "@/lib/studyScript";
import EpisodeList, { type EpisodeListItem } from "./EpisodeList";

const two = (n: number) => String(n).padStart(2, "0");
const pct = (sec: number, total: number) => Math.round((sec / total) * 100);
const mmss = (sec: number) => `${Math.floor(sec / 60)}분 ${two(sec % 60)}초`;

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

      <section aria-labelledby="script-flow" className="pt-8 md:pt-12">
        <SectionHeader caption="이번 원고의 흐름" label="FLOW" />
        <h2 id="script-flow" className="text-h3 text-fg md:text-h2">
          {study.name}
        </h2>
        <p className="mt-4 max-w-reading text-body text-fg-2 md:text-lead">{study.lead}</p>

        {/* 구간 길이 띠: 폭이 곧 시간 비율. 색은 면 밝기 두 단을 번갈아 쓴다 */}
        <div className="mt-8" role="img" aria-label={`구간 ${beats.length}개의 길이 비율. 아래 목록과 같은 순서입니다.`}>
          <div className="flex h-11 overflow-hidden rounded-control border border-line">
            {beats.map((b, i) => (
              <div
                key={b.start}
                style={{ flexGrow: b.sec, flexBasis: 0 }}
                className={cx(
                  "tnum flex min-w-0 items-center justify-center border-l border-canvas text-micro font-bold first:border-l-0",
                  i % 2 === 0 ? "bg-surface-3 text-fg" : "bg-surface-2 text-fg-2",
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

        <ol className="mt-8 overflow-hidden rounded-panel border border-line bg-surface">
          {beats.map((b, i) => (
            <li
              key={b.start}
              className="grid gap-4 border-b border-line-soft px-5 py-5 last:border-b-0 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-8 md:px-6 md:py-6"
            >
              <div>
                <p className="tnum text-caption text-fg-3">
                  <span className="font-bold text-fg">{two(i + 1)}</span> · {b.start}부터 {mmss(b.sec)} · 전체의 {pct(b.sec, total)}%
                </p>
                <h3 className="mt-1.5 text-h4 text-fg">{b.name}</h3>
                <p className="mt-1 text-body-sm font-semibold text-fg-1">{b.role}</p>
              </div>
              <ol className="grid gap-1.5 self-center text-body-sm text-fg-2">
                {b.moves.map((m, k) => (
                  <li key={k} className="flex gap-3">
                    <span aria-hidden="true" className="tnum w-4 shrink-0 text-fg-3">
                      {k + 1}
                    </span>
                    <span>{m}</span>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ol>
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
              <dd className="text-body-sm text-fg-2">{d.desc}</dd>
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
