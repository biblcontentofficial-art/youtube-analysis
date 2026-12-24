/**
 * 미감 스터디 한 회차(로그인 회원): 이번 주 주제 → 기사·영상 셋(내용 · 볼 만한 이유 · 따라 해 보기) → 이번 주 질문 → 지난 회차.
 * 유튜브 영상은 그 자리에서 재생한다. 기사는 원문의 대표 사진을 원문 서버에서 바로 불러와 출처와 함께 보여 준다(소유자 요청 2026-12-24).
 * 서버 컴포넌트로만 그린다(자료가 브라우저 묶음에 들어가지 않게, src/lib/studyPrivate.ts).
 */
import type { ReactNode } from "react";
import { SectionHeader } from "@/components/ui/section-header";
import { buttonClass } from "@/components/ui/button";
import { ExternalLinkIcon } from "@/components/ui/icons";
import type { AestheticItem, AestheticStudy } from "@/lib/studyAesthetic";
import EpisodeList from "./EpisodeList";
import StudyVideoPlayer from "./StudyVideoPlayer";

const thumb = (id: string) => `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`;

/** 원문의 대표 사진. 누르면 원문이 열린다. 사진을 못 불러오면 뒤에 있는 매체 이름이 보인다 */
function Photo({ item, image }: { item: AestheticItem; image: NonNullable<AestheticItem["image"]> }) {
  return (
    <figure>
      {/* 같은 링크가 아래 '원문 보러 가기'에 있어 키보드와 화면 낭독기에서는 건너뛴다 */}
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={-1}
        aria-hidden="true"
        className="relative flex items-center justify-center overflow-hidden rounded-panel border border-line bg-surface text-body text-fg-3"
        style={{ aspectRatio: Math.max(image.w / image.h, 0.8) }}
      >
        {item.site}
        {/* eslint-disable-next-line @next/next/no-img-element -- 남의 사진이라 우리 서버(next/image)를 거치지 않고 원문에서 바로 연다 */}
        <img src={image.src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" />
      </a>
      <figcaption className="mt-3 text-body-sm text-fg-3">사진 출처 {item.site}</figcaption>
    </figure>
  );
}

function Item({ item, no }: { item: AestheticItem; no: number }) {
  const rows = [
    { label: "내용", text: item.what },
    { label: "볼 만한 이유", text: item.why },
    { label: "따라 해 보기", text: item.use, key: true },
  ];
  const media = item.videoId ? (
    <StudyVideoPlayer key={item.videoId} id={item.videoId} title={item.title} image={thumb(item.videoId)} alt="" duration={`${item.min}분`} />
  ) : item.image ? (
    <Photo item={item} image={item.image} />
  ) : null;
  return (
    // 사진이 없는 글은 왼쪽을 비워 두지 않고 글만 한 칸으로 놓는다
    <article className={`grid gap-8 border-t border-line py-10 md:py-14 ${media ? "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-12" : ""}`}>
      {media ? <div className="min-w-0">{media}</div> : null}
      <div className="min-w-0 max-w-reading">
        <p className="tnum text-body-sm text-fg-3">
          {item.pick ? <span className="font-semibold text-fg">시간 없으면 이것부터 · </span> : null}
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
          {item.videoId ? "유튜브에서 보기" : "원문 보러 가기"}
          <ExternalLinkIcon size={16} />
          <span className="sr-only">(새 창)</span>
        </a>
      </div>
    </article>
  );
}

export default function AestheticStudyView({
  study,
  studies,
  comments,
}: {
  study: AestheticStudy;
  studies: AestheticStudy[];
  /** 이 회차 댓글(StudyComments) */
  comments: ReactNode;
}) {
  const { go } = study;
  return (
    <main id="main" className="mx-auto max-w-wide px-6 pb-24 lg:px-8">
      <section aria-labelledby="aesthetic-title" className="py-10 md:py-14">
        <p className="mb-10 text-body text-fg-2 md:mb-14">사진, 글자, 공간, 브랜드에서 잘 만든 것을 골라 왜 좋은지 같이 봅니다.</p>
        <p className="tnum text-body-sm text-fg-3">
          {study.no}회 · {study.date} · 다 보면 {study.items.reduce((a, i) => a + i.min, 0)}분
        </p>
        <h2 id="aesthetic-title" className="mt-3 text-h2 text-fg md:text-h1">
          {study.axis}
        </h2>
        <p className="mt-5 max-w-reading text-lead text-fg-1">{study.lead}</p>
      </section>

      {study.items.map((item, k) => (
        <Item key={item.url} item={item} no={k + 1} />
      ))}

      <section aria-label="이번 주 질문" className="grid gap-10 border-t border-line pt-10 md:pt-14 lg:grid-cols-2 lg:gap-12">
        <div>
          <h2 className="text-body-sm font-semibold text-fg-3">이번 주 질문</h2>
          <p className="mt-3 text-title text-fg">{study.question}</p>
        </div>
        {go ? (
          <div>
            <h2 className="text-body-sm font-semibold text-fg-3">가 볼 만한 곳</h2>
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

      {comments}

      {studies.length > 1 ? (
        <section aria-labelledby="aesthetic-list" className="pt-16 md:pt-24">
          <SectionHeader caption="지난 회차도 모두 볼 수 있습니다" label="ARCHIVE" />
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
