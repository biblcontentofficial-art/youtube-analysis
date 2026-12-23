/**
 * 미감 스터디 한 회차(팀비블 전용): 오늘의 주제 → 볼 것 셋(볼 것 · 왜 좋은가 · 내 채널에 쓰기) → 오늘의 질문 → 지난 회차.
 * 유튜브 영상은 그 자리에서 재생한다. 기사 사진은 남의 저작물이라 싣지 않고, 대표 사진의 색 비율만 보여 주고 원문으로 보낸다.
 * 서버 컴포넌트로만 그린다(자료가 브라우저 묶음에 들어가지 않게, src/lib/studyPrivate.ts).
 */
import { SectionHeader } from "@/components/ui/section-header";
import { buttonClass } from "@/components/ui/button";
import { ExternalLinkIcon } from "@/components/ui/icons";
import type { AestheticItem, AestheticStudy } from "@/lib/studyAesthetic";
import EpisodeList from "./EpisodeList";
import StudyVideoPlayer from "./StudyVideoPlayer";

const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;
const weekday = (date: string) => "일월화수목금토"[new Date(`${date.replaceAll(".", "-")}T00:00:00Z`).getUTCDay()];

function ColorBar({ colors }: { colors: { hex: string; pct: number }[] }) {
  return (
    <figure>
      <div
        role="img"
        aria-label={`대표 사진의 색 비율, ${colors.map((c) => `${c.hex} ${c.pct}%`).join(", ")}`}
        className="flex aspect-[2/1] overflow-hidden rounded-panel border border-line md:aspect-video"
      >
        {colors.map((c) => (
          <span key={c.hex} style={{ backgroundColor: c.hex, flexGrow: c.pct }} className="basis-0" />
        ))}
      </div>
      <figcaption className="mt-3 text-body-sm text-fg-3">대표 사진에서 넓은 자리를 차지하는 색부터 차례로 놓았습니다</figcaption>
    </figure>
  );
}

function Item({ item, no }: { item: AestheticItem; no: number }) {
  const rows = [
    { label: "볼 것", text: item.what },
    { label: "왜 좋은가", text: item.why },
    { label: "내 채널에 쓰기", text: item.use, key: true },
  ];
  return (
    <article className="grid gap-8 border-t border-line py-10 md:py-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12">
      <div className="min-w-0">
        {item.videoId ? (
          <StudyVideoPlayer key={item.videoId} id={item.videoId} title={item.title} image={thumb(item.videoId)} alt="" duration={`${item.min}분`} />
        ) : item.colors?.length ? (
          <ColorBar colors={item.colors} />
        ) : null}
      </div>
      <div className="min-w-0">
        <p className="tnum text-body-sm text-fg-3">
          {item.pick ? <span className="font-semibold text-fg">하나만 본다면 · </span> : null}
          {item.site} · {item.lang} · {item.min}분
        </p>
        <h3 className="mt-2 text-title text-fg md:text-h3">
          <span className="tnum mr-2.5 text-silver">{no}</span>
          {item.title}
        </h3>
        <dl className="mt-6 grid gap-5">
          {rows.map((r) => (
            <div key={r.label}>
              <dt className="text-body-sm font-semibold text-fg-3">{r.label}</dt>
              <dd className={`mt-1 text-body leading-relaxed ${r.key ? "font-semibold text-fg" : "text-fg-1"}`}>{r.text}</dd>
            </div>
          ))}
        </dl>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className={`${buttonClass({ variant: "secondary" })} mt-7`}>
          {item.videoId ? "유튜브에서 보기" : "원문에서 사진과 글 보기"}
          <ExternalLinkIcon size={16} />
          <span className="sr-only">(새 창)</span>
        </a>
      </div>
    </article>
  );
}

export default function AestheticStudyView({ study, studies }: { study: AestheticStudy; studies: AestheticStudy[] }) {
  const { go } = study;
  return (
    <main id="main" className="mx-auto max-w-wide px-6 pb-24 lg:px-8">
      <section aria-labelledby="aesthetic-title" className="py-10 md:py-14">
        <p className="tnum text-body-sm text-fg-3">
          {study.no}회 · {study.date} {weekday(study.date)}요일 · 모두 {study.items.reduce((a, i) => a + i.min, 0)}분
        </p>
        <h2 id="aesthetic-title" className="mt-3 text-h2 text-fg md:text-h1">
          {study.axis}
        </h2>
        <p className="mt-5 max-w-reading text-lead text-fg-1">{study.lead}</p>
      </section>

      {study.items.map((item, k) => (
        <Item key={item.url} item={item} no={k + 1} />
      ))}

      <section aria-label="오늘의 질문" className="grid gap-10 border-t border-line pt-10 md:pt-14 lg:grid-cols-2 lg:gap-12">
        <div>
          <h2 className="text-body-sm font-semibold text-fg-3">오늘의 질문</h2>
          <p className="mt-3 text-title text-fg">{study.question}</p>
        </div>
        {go ? (
          <div>
            <h2 className="text-body-sm font-semibold text-fg-3">직접 가 보기</h2>
            <a
              href={go.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 text-lead font-bold text-fg underline decoration-line-strong underline-offset-8 transition-colors hover:decoration-fg"
            >
              {go.title}
              <ExternalLinkIcon size={16} />
              <span className="sr-only">(새 창)</span>
            </a>
            <p className="mt-4 text-body leading-relaxed text-fg-1">{go.text}</p>
          </div>
        ) : null}
      </section>

      {studies.length > 1 ? (
        <section aria-labelledby="aesthetic-list" className="pt-16 md:pt-24">
          <SectionHeader caption="매일 한 회씩 쌓입니다" label="ARCHIVE" />
          <h2 id="aesthetic-list" className="mb-8 text-h3 text-fg md:text-h2">
            전체 회차
          </h2>
          <EpisodeList
            basePath="/study/aesthetic"
            kind="aesthetic"
            current={study.no}
            items={studies.map((s) => ({
              no: s.no,
              date: s.date,
              title: s.axis,
              sub: s.items.map((i) => i.title).join(" · "),
            }))}
          />
        </section>
      ) : null}
    </main>
  );
}
