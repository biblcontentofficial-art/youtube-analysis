/**
 * 썸네일 스터디 한 회차: 영상·수치 → 이번 구조(쓰는 내용 · 원본 · 적용 예) → 주제별 활용 → 전체 회차.
 * 분석 글은 넣지 않는다(워크스페이스 04_스터디/README.md 작성 규칙). 흰 글자는 지금 쓸 것(적용 예·예시 마지막 줄)에만.
 */
import { SectionHeader } from "@/components/ui/section-header";
import { cx } from "@/components/ui/button";
import type { StudyEpisode, StudyTopic, StudyVideo, TopicHistoryItem } from "@/lib/study";
import TopicExplorer from "./TopicExplorer";
import EpisodeList from "./EpisodeList";

/** '100.3만' → 숫자는 흰색, 단위는 실버 */
function Num({ value }: { value: string }) {
  const m = value.match(/^([\d.,]+)(.*)$/);
  return m ? (
    <>
      {m[1]}
      <span className="text-silver">{m[2]}</span>
    </>
  ) : (
    <>{value}</>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-l border-line px-4 py-4 first:border-l-0 first:pl-0 lg:border-l-0 lg:border-t lg:px-0 lg:py-5">
      <dd className="tnum text-title text-fg md:text-h3">
        <Num value={value} />
      </dd>
      <dt className="mt-1 text-caption text-fg-3">{label}</dt>
    </div>
  );
}

/** 썸네일 바로 아래: 채널 프로필 사진과 구독자·조회수를 크게(소유자 요청 2026-12-22) */
function ChannelBand({ video, avatar }: { video: StudyVideo; avatar?: string }) {
  return (
    <div className="mt-5 flex flex-col gap-5 md:mt-6 md:flex-row md:items-center md:justify-between md:gap-8 lg:flex-col lg:items-stretch lg:gap-5 nav:flex-row nav:items-center nav:gap-8">
      <div className="flex min-w-0 items-center gap-4">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatar}
            alt={`${video.channel} 채널 프로필 사진`}
            width={240}
            height={240}
            className="size-16 shrink-0 rounded-full border border-line md:size-20 nav:size-24"
          />
        ) : null}
        <p className="min-w-0 break-keep text-lead font-bold leading-snug text-fg [overflow-wrap:anywhere]">{video.channel}</p>
      </div>
      <dl className="grid shrink-0 grid-cols-2 gap-x-8 md:flex md:gap-x-10">
        {[
          { label: "구독자", value: video.subs },
          { label: "조회수", value: video.views },
        ].map((s) => (
          <div key={s.label} className="flex flex-col">
            <dt className="text-body-sm font-semibold text-fg-3">{s.label}</dt>
            <dd className="whitespace-nowrap text-h2 text-fg nav:text-h1">
              <Num value={s.value} />
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const HOW_GRID = "md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)] md:gap-6";

export default function ThumbStudy({
  episode,
  episodes,
  topics,
  history,
}: {
  episode: StudyEpisode;
  episodes: StudyEpisode[];
  topics: StudyTopic[];
  history: Record<string, TopicHistoryItem[]>;
}) {
  const v = episode.video;
  return (
    <main id="main" className="mx-auto max-w-wide px-6 pb-24 lg:px-8">
      <section
        aria-labelledby="study-video"
        className="grid gap-8 py-8 md:py-10 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-10"
      >
        <div className="min-w-0 self-start">
          <figure className="relative overflow-hidden rounded-panel border border-line bg-surface-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={episode.image} alt={v.alt} width={1280} height={720} className="h-auto w-full" />
            <span className="tnum absolute bottom-3 right-3 rounded-md bg-canvas/80 px-1.5 py-0.5 text-caption font-semibold text-fg">
              {v.duration}
            </span>
          </figure>
          <ChannelBand video={v} avatar={episode.avatar} />
        </div>
        <div className="flex min-w-0 flex-col gap-6 lg:border-l lg:border-line lg:pl-8">
          <div>
            <p className="tnum text-caption text-fg-3">
              {episode.no}회 · {episode.date}
            </p>
            <h2 id="study-video" className="mt-2 text-title text-fg">
              {v.title}
            </h2>
            <p className="tnum mt-2 text-body-sm text-fg-3">
              {v.published} 게시
            </p>
          </div>
          <dl className="grid grid-cols-2 border-y border-line lg:grid-cols-1 lg:border-y-0 lg:border-b">
            <Stat label="구독자 대비" value={v.subRatio} />
            <Stat label="채널 평소 대비" value={v.channelRatio} />
          </dl>
        </div>
      </section>

      <section aria-labelledby="study-structure" className="pt-8 md:pt-12">
        <SectionHeader caption="이번 구조" label="STRUCTURE" />
        <h2 id="study-structure" className="text-h3 text-fg md:text-h2">
          {episode.structure}
        </h2>
        <p className="mt-4 max-w-reading text-body text-fg-2 md:text-lead">{episode.lead}</p>

        <div className="mt-8 overflow-hidden rounded-panel border border-line bg-surface">
          <div aria-hidden="true" className={cx("hidden border-b border-line px-6 py-3 text-micro text-fg-3 md:grid", HOW_GRID)}>
            <span>쓰는 내용</span>
            <span>원본</span>
            <span className="text-fg">적용 예</span>
          </div>
          {episode.how.map((h) => (
            <div
              key={h.label}
              className={cx("grid gap-4 border-b border-line-soft px-5 py-5 last:border-b-0 md:px-6 md:py-6", HOW_GRID)}
            >
              <div>
                <h3 className="text-ui font-bold text-fg">{h.label}</h3>
                <p className="mt-1.5 text-body-sm text-fg-3">{h.desc}</p>
              </div>
              <p className={cx("text-fg-3", h.plain ? "text-body-sm" : "text-ui font-semibold md:text-lead")}>
                <span className="mb-1 block text-micro font-medium text-fg-3 md:hidden">원본</span>
                {h.orig}
              </p>
              <p className={cx("text-fg", h.plain ? "text-body-sm font-semibold" : "text-ui font-bold md:text-lead")}>
                <span className="mb-1 block text-micro font-medium text-fg-3 md:hidden">적용 예</span>
                {h.apply}
              </p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-caption text-fg-3">{episode.reference}</p>
      </section>

      <section aria-labelledby="study-topics" className="pt-16 md:pt-24">
        <SectionHeader caption="내 주제를 누르면 사진 구성과 제목, 지난 회차 문구까지 봅니다" label="TOPICS" />
        <h2 id="study-topics" className="text-h3 text-fg md:text-h2">
          주제별 활용
        </h2>
        <TopicExplorer episodeNo={episode.no} uses={episode.uses} topics={topics} history={history} />
      </section>

      <section aria-labelledby="study-episodes" className="pt-16 md:pt-24">
        <SectionHeader caption={`지금까지 ${episodes.length}회`} label="EPISODES" />
        <h2 id="study-episodes" className="mb-6 text-h3 text-fg md:text-h2">
          전체 회차
        </h2>
        <EpisodeList
          basePath="/study"
          current={episode.no}
          items={episodes.map((e) => ({
            no: e.no,
            date: e.date,
            title: e.structure,
            sub: e.video.copy,
            image: e.image,
          }))}
        />
      </section>
    </main>
  );
}
