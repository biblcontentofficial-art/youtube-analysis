/**
 * 원고 스터디 한 회차(유료 회원 전용). 내용 요약이 아니라 흐름을 본다:
 * 한눈에 보기(순서·시간 배분) → 이 원고의 구조 → 구간별 흐름(인트로·본론 1~4·아웃트로) → 내 원고에 옮기는 틀.
 *
 * 2026-12-22 소유자 요청 '설명 디테일은 유지하고 가독성을 뛰어나게':
 * - 읽을 내용이 꼬리표보다 앞에 온다. 역할 이름은 상자 없이 한 줄로 세우고, 내용은 16px 밝은 글자.
 * - 구간마다 있던 '문장 역할 순서' 칩은 뺐다. 왼쪽에 세운 역할 이름을 위에서 아래로 읽으면 같은 순서다.
 * - 주장·결론 줄만 굵은 흰 글자. 훑어볼 때 멈출 곳이다.
 * - 목차(ScriptToc)로 바로 옮겨 간다. 옮기는 틀과 적용한 예는 한 줄에 나란히 둔다.
 * 2026-12-24 소유자 요청 '글의 구조가 핵심, 시각화해서 모양으로': '이 원고의 구조' 맨 위에 구조 모양(ScriptShape)과 읽는 법을 둔다.
 * '반복 순서(loop)'·'끝까지 보게 하는 장치(devices)' 칸은 2026-12-09 소유자 요청으로 뺐다(자료에 있어도 그리지 않음).
 * 서버 컴포넌트로만 그린다(자료가 브라우저 묶음에 들어가지 않게, src/lib/studyScript.ts).
 */
import type { ReactNode } from "react";
import { SectionHeader } from "@/components/ui/section-header";
import { cx } from "@/components/ui/button";
import type { ScriptBeat, ScriptMove, ScriptStudy, ShapeCell, ShapeKind } from "@/lib/studyScript";
import EpisodeList, { type EpisodeListItem } from "./EpisodeList";
import StudyVideoPlayer from "./StudyVideoPlayer";
import ScriptShape, { ShapeFigure, type ShapeItem } from "./ScriptShape";
import ScriptToc, { type TocItem } from "./ScriptToc";

const two = (n: number) => String(n).padStart(2, "0");
const pct = (sec: number, total: number) => Math.round((sec / total) * 100);
const mmss = (sec: number) => (sec < 60 ? `${sec}초` : `${Math.floor(sec / 60)}분${sec % 60 ? ` ${sec % 60}초` : ""}`);
/** 가운뎃점·화살표가 줄 맨 앞으로 넘어가지 않게 앞 칸을 붙인다 */
const keep = (t: string) => t.replace(/ ([·→+]) /g, "\u00a0$1 ");

const moveFn = (m: ScriptMove) => (typeof m === "string" ? null : m.fn);
const moveText = (m: ScriptMove) => (typeof m === "string" ? m : m.text);
/** 훑어볼 때 멈출 줄 */
const KEY_FN = new Set(["주장", "결론"]);

interface Chapter {
  id: string;
  /** 인트로 · 본론 1 · 아웃트로 */
  name: string;
  /** 본론 묶음의 기능 이름(전제, 예상 반론 …) */
  title?: string;
  summary?: string;
  flow: string[];
  dev?: string[];
  /** 본론의 첫 묶음 위에 한 번 붙는 본론 전체 요약 */
  partIntro?: { name: string; summary?: string; flow: string[] };
  items: { b: ScriptBeat; i: number }[];
  startSec: number;
  sec: number;
  start: string;
  end: string;
}

/** 이어진 같은 묶음끼리 모은다. part·section 이 없는 옛 자료는 한 묶음 */
function toChapters(study: ScriptStudy): Chapter[] {
  const out: (Chapter & { key: string })[] = [];
  let at = 0;
  study.beats.forEach((b, i) => {
    const key = `${b.part ?? ""}|${b.section ?? ""}`;
    const last = out[out.length - 1];
    if (last && last.key === key) {
      last.items.push({ b, i });
      last.sec += b.sec;
    } else {
      const part = study.parts?.find((x) => x.name === b.part);
      const section = study.sections?.find((x) => x.name === b.section);
      const firstOfPart = !out.some((c) => c.items[0].b.part === b.part);
      out.push({
        key,
        id: `flow-${out.length + 1}`,
        name: b.section ?? b.part ?? "전체 흐름",
        title: section?.title,
        summary: b.section ? section?.summary : part?.summary,
        flow: (b.section ? section?.flow : part?.flow) ?? [],
        dev: section?.dev,
        partIntro: b.section && b.part && firstOfPart ? { name: b.part, summary: part?.summary, flow: part?.flow ?? [] } : undefined,
        items: [{ b, i }],
        startSec: at,
        sec: b.sec,
        start: b.start,
        end: study.video.duration,
      });
    }
    at += b.sec;
  });
  out.forEach((c, k) => {
    if (out[k + 1]) c.end = out[k + 1].start;
  });
  return out;
}

/** 구조 모양을 읽는 법. 근거와 쓰는 기준은 04_스터디/글의구조_이론.md */
const SHAPE_GUIDE: { name: string; desc: string; kind: ShapeKind; cells: ShapeCell[] }[] = [
  {
    name: "위에서 좁아지는 모양",
    desc: "인트로입니다. 누구나 아는 넓은 말로 시작해 오늘 다룰 1가지로 좁힙니다. 처음부터 좁은 이야기를 꺼내면 자기 이야기로 듣는 사람이 적어집니다.",
    kind: "narrow",
    cells: ["넓은 말", "오늘 이야기"],
  },
  {
    name: "아래로 넓어지는 모양",
    desc: "아웃트로입니다. 본론에서 한 구체적인 이야기를 누구에게나 통하는 말로 다시 넓힙니다. 짧고 재미있는 영상은 넓히지 않고 바로 끊기도 합니다.",
    kind: "widen",
    cells: ["본론 정리", "모두에게 하는 말"],
  },
  {
    name: "나란한 칸",
    desc: "순서를 바꿔도 되는 나열입니다. 추천이나 총정리에 맞습니다. 칸끼리 이어지지 않아 잊기 쉬우니, 칸마다 같은 순서로 말하고 앞뒤에서 하나로 묶어 줍니다.",
    kind: "list",
    cells: ["하나", "둘", "셋"],
  },
  {
    name: "화살표 칸",
    desc: "앞을 들어야 뒤가 이해되는 순서입니다. 시간, 원인과 결과, 질문과 답이 여기에 들어갑니다. 내용이 이어져 있어서 나열보다 잘 기억됩니다.",
    kind: "order",
    cells: ["원인", "과정", "결과"],
  },
  {
    name: "마주 보는 칸",
    desc: "둘을 견주는 대조입니다. 무엇이 다른지 바로 보여서, 고르는 기준이나 흔한 착각을 이야기할 때 맞습니다.",
    kind: "versus",
    cells: ["이쪽", "저쪽"],
  },
  {
    name: "점선 칸과 흰 칸",
    desc: "점선은 질문이나 의심이고 흰색은 이 원고의 답입니다. 이야기나 실험은 둘 사이를 멀게 두어 궁금하게 만들고, 방법을 알려 주는 영상은 답을 앞쪽에 둡니다.",
    kind: "order",
    cells: [
      { t: "질문", as: "ask" },
      { t: "답", as: "answer" },
    ],
  },
];

/** 이름표 + 값 한 줄: 역할 순서 · 전개 방식 */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-4">
      <dt className="w-16 shrink-0 text-body-sm text-fg-3">{label}</dt>
      <dd className="min-w-0 text-body-sm text-fg-2">{children}</dd>
    </div>
  );
}

function Bullets({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className={cx("grid gap-1.5", className)}>
      {items.map((t, k) => (
        <li key={k} className="flex gap-3">
          <span aria-hidden="true" className="mt-[0.75em] size-1 shrink-0 rounded-full bg-fg-3" />
          <span className="min-w-0">{keep(t)}</span>
        </li>
      ))}
    </ul>
  );
}

/** 한 구간. 넓은 화면은 왼쪽에 무엇을 하는 구간인지, 오른쪽에 문장 순서 */
function Beat({ b, i, total }: { b: ScriptBeat; i: number; total: number }) {
  return (
    <li className="grid gap-5 border-b border-line px-5 py-6 last:border-b-0 md:px-8 md:py-8 xl:grid-cols-[14.5rem_minmax(0,1fr)] xl:gap-10">
      <div>
        <h4 className="flex items-baseline gap-2.5 text-h4 text-fg">
          <span className="tnum shrink-0 text-silver">{two(i + 1)}</span>
          {b.name}
        </h4>
        <p className="mt-1.5 text-body text-fg-1">{keep(b.role)}</p>
        <p className="tnum mt-3 text-body-sm text-fg-3">
          {b.start}부터 {mmss(b.sec)} · 전체의 {pct(b.sec, total)}%
        </p>
        {b.dev?.length ? (
          <p className="mt-0.5 text-body-sm text-fg-3">
            전개 <span className="ml-1 text-fg-2">{keep(b.dev.join(" · "))}</span>
          </p>
        ) : null}
      </div>
      <ol className="grid content-start gap-y-2.5">
        {b.moves.map((m, k) => {
          const fn = moveFn(m);
          const key = fn !== null && KEY_FN.has(fn);
          return (
            <li key={k} className="grid grid-cols-[4.25rem_minmax(0,1fr)] items-baseline gap-x-3 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-x-4">
              {fn ? <span className={cx("text-body-sm font-semibold", key ? "text-fg" : "text-fg-3")}>{fn}</span> : null}
              <span className={cx("text-body leading-relaxed", key ? "font-bold text-fg" : "text-fg-1", !fn && "col-span-2")}>{keep(moveText(m))}</span>
            </li>
          );
        })}
      </ol>
    </li>
  );
}

export default function ScriptStudyView({
  study,
  image,
  list,
  comments,
}: {
  study: ScriptStudy;
  /** 같은 회차 썸네일(public/study/NNN.jpg) */
  image?: string;
  list: EpisodeListItem[];
  /** 이 회차 댓글(StudyComments) */
  comments: ReactNode;
}) {
  const { video: v, total, frame } = study;
  const chapters = toChapters(study);
  // 틀의 '본론 2 · 해결책(4개 반복)'과 적용 예의 '본론 2 · 해결책'을 앞 이름으로 짝짓는다
  const applyOf = (label: string) => frame.apply?.rows.find((r) => r.label.split(" · ")[0] === label.split(" · ")[0]);
  const flowToc: TocItem[] = chapters.map((c) => ({ id: c.id, label: c.title ? `${c.name} ${c.title}` : c.name, time: c.start, sub: true }));
  const toc: TocItem[] = [
    { id: "script-summary", label: "한눈에 보기" },
    ...(study.structure?.length ? [{ id: "script-structure", label: "이 원고의 구조" }] : []),
    { id: "script-flow", label: "구간별 흐름" },
    ...flowToc,
    { id: "script-frame", label: frame.title },
  ];
  const steps = study.steps ?? [];
  const shapeItems: ShapeItem[] = (study.shape?.map ?? []).flatMap((block) => {
    const c = chapters.find((x) => x.name === block.at);
    return c ? [{ ...block, title: c.title, href: `#${c.id}`, time: `${c.start}~${c.end} · 전체의 ${pct(c.sec, total)}%` }] : [];
  });

  return (
    <main id="main" className="mx-auto max-w-wide px-6 pb-24 lg:px-8">
      <section aria-labelledby="script-title" className="grid gap-8 py-8 md:py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-12">
        <div className="min-w-0">
          {image ? (
            <StudyVideoPlayer key={study.no} id={v.id} title={v.title} image={image} alt="" />
          ) : null}
          <p className="mt-4 text-ui font-semibold text-fg-1">{v.title}</p>
          <p className="tnum mt-1.5 text-body-sm text-fg-3">
            {keep(`${v.channel} · ${v.duration} · 조회수 ${v.views}${v.length ? ` · ${v.length}` : ""}`)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="tnum text-body-sm text-fg-3">
            {study.no}회 · {study.date}
          </p>
          <h2 id="script-title" className="mt-3 text-h3 text-fg md:text-h2">
            {study.name}
          </h2>
          {study.notes?.length ? (
            <div className="mt-6 border-t border-line pt-5">
              <h3 className="text-body-sm font-semibold text-fg-3">보기 전에 알아 둘 것</h3>
              <Bullets items={study.notes} className="mt-3 text-ui text-fg-2" />
            </div>
          ) : study.note ? (
            <p className="mt-6 text-ui text-fg-2">{keep(study.note)}</p>
          ) : null}
        </div>
      </section>

      <div className="lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:gap-12 xl:gap-16">
        <ScriptToc items={toc} variant="side" />

        <div className="min-w-0">
          <section id="script-summary" aria-labelledby="script-summary-title" className="pt-6 lg:pt-0">
            <SectionHeader caption="먼저 큰 순서부터" label="SUMMARY" />
            <h2 id="script-summary-title" className="text-h3 text-fg md:text-h2">
              한눈에 보기
            </h2>
            {steps.length ? (
              <ol className={cx("mt-8 grid gap-x-6 sm:grid-cols-2 sm:gap-y-7", steps.length === 3 ? "xl:grid-cols-3" : "xl:grid-cols-4")}>
                {steps.map((t, k) => (
                  <li key={k} className="flex items-baseline gap-4 border-t border-line py-3 sm:block sm:border-line-strong sm:pb-0">
                    <span className="tnum text-body-sm font-bold text-silver">{two(k + 1)}</span>
                    <p className="text-body font-semibold leading-snug text-fg sm:mt-1.5 sm:text-lead sm:leading-snug">{keep(t)}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-4 max-w-reading text-lead text-fg-1">{keep(study.lead)}</p>
            )}
            {steps.length && study.extra ? <p className="mt-5 sm:mt-8 text-body text-fg-2">{study.extra}</p> : null}

            {/* 시간 배분: 막대의 자리와 폭이 곧 영상 속 위치와 길이. 줄을 누르면 그 구간으로 간다 */}
            <h3 className="mt-12 text-h4 text-fg">시간 배분</h3>
            <ol className="mt-4 border-t border-line">
              {chapters.map((c) => (
                <li key={c.id} className="border-b border-line-soft">
                  <a
                    href={`#${c.id}`}
                    className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 md:grid-cols-[12rem_minmax(0,1fr)_7.5rem] md:gap-x-6"
                  >
                    <span className="text-ui font-semibold text-fg-1 group-hover:text-fg">
                      {c.name}
                      {c.title ? <span className="ml-2 font-normal text-fg-2">{c.title}</span> : null}
                    </span>
                    <span aria-hidden="true" className="col-span-2 row-start-2 h-2 rounded-sm bg-surface-2 md:col-span-1 md:col-start-2 md:row-start-1 md:h-3">
                      <span
                        className="block h-full min-w-1 rounded-sm bg-silver transition-colors group-hover:bg-fg"
                        style={{ marginLeft: `${(c.startSec / total) * 100}%`, width: `${(c.sec / total) * 100}%` }}
                      />
                    </span>
                    <span className="tnum text-right text-body-sm text-fg-3">
                      {mmss(c.sec)} <span className="ml-1 inline-block min-w-9 whitespace-nowrap font-semibold text-fg-1">{pct(c.sec, total)}%</span>
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </section>

          {study.structure?.length ? (
            <section id="script-structure" aria-labelledby="script-structure-title" className="pt-16 md:pt-20">
              <SectionHeader caption="어떻게 짠 글인가" label="STRUCTURE" />
              <h2 id="script-structure-title" className="text-h3 text-fg md:text-h2">
                이 원고의 구조
              </h2>
              {study.shape && shapeItems.length ? (
                <div className="mb-14 mt-8">
                  <h3 className="text-title text-fg md:text-h3">{study.shape.name}</h3>
                  <p className="mt-3 max-w-reading text-body text-fg-1 md:text-lead">{study.shape.why}</p>
                  <p className="mt-6 text-body-sm text-fg-3">
                    <span className="pointer-coarse:hidden">모양에 마우스를 올리면</span>
                    <span className="hidden pointer-coarse:inline">모양을 누르면</span> 그 자리에서 어떤 이야기를 했는지 나옵니다.
                  </p>
                  <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-body-sm text-fg-2">
                    <li className="flex items-center gap-2">
                      <span aria-hidden="true" className="h-3.5 w-6 border border-dashed border-line-control" />
                      질문이나 의심
                    </li>
                    <li className="flex items-center gap-2">
                      <span aria-hidden="true" className="h-3.5 w-6 bg-accent" />이 원고의 답
                    </li>
                    <li>폭이 넓으면 원칙이나 결론, 좁으면 사례나 방법</li>
                  </ul>
                  <div className="mt-6">
                    <ScriptShape key={study.no} items={shapeItems} />
                  </div>
                  <details className="group mt-8 border-y border-line">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-ui font-semibold text-fg [&::-webkit-details-marker]:hidden">
                      모양 읽는 법
                      <span aria-hidden="true" className="text-body-sm font-normal text-fg-3 group-open:hidden">
                        펼치기
                      </span>
                      <span aria-hidden="true" className="hidden text-body-sm font-normal text-fg-3 group-open:inline">
                        접기
                      </span>
                    </summary>
                    <ul className="grid gap-x-10 gap-y-9 pb-9 pt-3 md:grid-cols-2">
                      {SHAPE_GUIDE.map((g) => (
                        <li key={g.name} className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-start gap-5 sm:grid-cols-[10rem_minmax(0,1fr)]">
                          <ShapeFigure kind={g.kind} cells={g.cells} wide compact />
                          <div>
                            <h4 className="text-body font-bold text-fg">{g.name}</h4>
                            <p className="mt-1 text-ui text-fg-2">{g.desc}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              ) : null}
              <dl className="mt-8 grid gap-4 md:grid-cols-2">
                {study.structure.map((row) => (
                  <div key={row.label} className="rounded-panel border border-line bg-surface p-5 md:p-7">
                    <dt>
                      <span className="block text-body-sm text-fg-3">{row.label}</span>
                      <span className="mt-1 block text-h4 text-fg md:text-title">{row.value}</span>
                    </dt>
                    <dd>
                      <Bullets items={row.points} className="mt-4 text-body text-fg-1" />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          <section id="script-flow" aria-labelledby="script-flow-title" className="pt-16 md:pt-20">
            <SectionHeader caption="문장이 하는 일을 순서대로" label="FLOW" />
            <h2 id="script-flow-title" className="text-h3 text-fg md:text-h2">
              구간별 흐름
            </h2>
            <p className="mt-4 text-body text-fg-2">
              왼쪽은 그 문장이 글에서 하는 일, 오른쪽은 실제로 한 말의 내용입니다. <strong className="font-bold text-fg">굵은 줄</strong>이 이 원고의 주장과 결론입니다.
            </p>
            <ScriptToc items={flowToc} variant="bar" />

            {chapters.map((c, ci) => (
              <div key={c.id}>
                {c.partIntro?.summary ? (
                  <div className="mt-14 border-l-2 border-line-hover pl-5 md:mt-16 md:pl-6">
                    <p className="text-h4 text-fg">{c.partIntro.name}</p>
                    <p className="mt-2 text-body text-fg-1">{keep(c.partIntro.summary)}</p>
                    {c.partIntro.flow.length ? <p className="mt-1.5 text-body-sm text-fg-3">{keep(c.partIntro.flow.join(" → "))}</p> : null}
                  </div>
                ) : null}
                <section id={c.id} aria-labelledby={`${c.id}-title`} className={cx("max-lg:scroll-mt-10", c.partIntro || ci === 0 ? "pt-10" : "pt-14 md:pt-16")}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <h3 id={`${c.id}-title`} className="text-title text-fg md:text-h3">
                      {c.name}
                      {c.title ? <span className="ml-2.5 text-silver">{c.title}</span> : null}
                    </h3>
                    <p className="tnum text-body-sm text-fg-3">
                      {c.start}~{c.end} · 전체의 {pct(c.sec, total)}%
                    </p>
                  </div>
                  {c.summary ? <p className="mt-3 text-body text-fg-1 md:text-lead">{keep(c.summary)}</p> : null}
                  {c.flow.length || c.dev?.length ? (
                    <dl className="mt-4 grid gap-1.5">
                      {c.flow.length ? <Fact label="역할 순서">{keep(c.flow.join(" → "))}</Fact> : null}
                      {c.dev?.length ? <Fact label="전개 방식">{keep(c.dev.join(" · "))}</Fact> : null}
                    </dl>
                  ) : null}
                  <ol className="mt-6 overflow-hidden rounded-panel border border-line bg-surface">
                    {c.items.map(({ b, i }) => (
                      <Beat key={b.start} b={b} i={i} total={total} />
                    ))}
                  </ol>
                </section>
              </div>
            ))}
          </section>

          <section id="script-frame" aria-labelledby="script-frame-title" className="pt-16 md:pt-20">
            <SectionHeader caption="내 주제로 바꿔 쓰기" label="FRAME" />
            <h2 id="script-frame-title" className="text-h3 text-fg md:text-h2">
              {frame.title}
            </h2>
            <p className="mt-4 text-body text-fg-2">{keep(frame.desc)}</p>
            {frame.apply ? (
              <p className="mt-6 rounded-card border border-line bg-surface px-5 py-4 text-body text-fg-2">
                {frame.apply.title} <strong className="ml-1 font-bold text-fg">{frame.apply.topic}</strong>
              </p>
            ) : null}
            <ol className="mt-8 grid gap-4">
              {frame.rows.map((r) => {
                const a = applyOf(r.label);
                return (
                  <li key={r.label} className="rounded-panel border border-line bg-surface px-5 py-6 md:px-8">
                    <h3 className="text-h4 text-fg">{keep(r.label)}</h3>
                    <div className={cx("mt-4 grid gap-6", a && "md:grid-cols-2 md:gap-10")}>
                      <div>
                        <h4 className="text-body-sm font-semibold text-fg-3">넣을 것</h4>
                        <ol className="mt-2.5 grid gap-1.5">
                          {r.slots.map((s, k) => (
                            <li key={k} className="flex gap-3 text-body font-semibold text-fg">
                              <span className="tnum w-4 shrink-0 font-normal text-fg-3">{k + 1}</span>
                              <span className="min-w-0">{keep(s)}</span>
                            </li>
                          ))}
                        </ol>
                      </div>
                      {a ? (
                        <div className="border-t border-line pt-5 md:border-l md:border-t-0 md:pl-10 md:pt-0">
                          <h4 className="text-body-sm font-semibold text-fg-3">적용한 예</h4>
                          {a.items?.length ? (
                            <Bullets items={a.items} className="mt-2.5 text-body text-fg-1" />
                          ) : (
                            <p className="mt-2.5 text-body text-fg-1">{keep(a.text)}</p>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      </div>

      {comments}

      {list.length > 1 ? (
        <section aria-labelledby="script-episodes" className="pt-16 md:pt-20">
          <SectionHeader caption={`지금까지 ${list.length}회`} label="EPISODES" />
          <h2 id="script-episodes" className="mb-6 text-h3 text-fg md:text-h2">
            전체 회차
          </h2>
          <EpisodeList basePath="/study/script" kind="script" current={study.no} items={list} />
        </section>
      ) : null}
    </main>
  );
}
