/**
 * 원고 스터디 한 회차(유료 회원 전용). 영상 → 글의 구조 그림 하나 → 댓글 → 지난 회차.
 *
 * 2026-12-24 소유자 요청 '한눈에 보기와 원고의 구조를 합치고, 글 구조 시각화된 것만. 텍스트는 간결하게':
 * 시간 배분, 구조 카드, 구간별 흐름, 옮겨 쓰는 틀을 화면에서 뺐다. 구간 기록(beats)은 원본 자료에만 남아 있고 그림의 근거로 쓴다.
 * 서버 컴포넌트에서 자료를 읽고, 지금 보는 회차의 그림만 브라우저로 보낸다(src/lib/studyScript.ts).
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { SectionHeader } from "@/components/ui/section-header";
import type { ScriptStudy } from "@/lib/studyScript";
import EpisodeList, { type EpisodeListItem } from "./EpisodeList";
import ScriptStructure from "./ScriptStructure";
import StudyVideoPlayer from "./StudyVideoPlayer";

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
  const { video: v, art } = study;
  return (
    <main id="main" className="mx-auto max-w-wide px-6 pb-24 lg:px-8">
      <section aria-labelledby="script-title" className="grid gap-6 py-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:items-center md:gap-10 md:py-12 lg:gap-12">
        {image ? <StudyVideoPlayer key={study.no} id={v.id} title={v.title} image={image} alt="" /> : null}
        <div className="min-w-0">
          <p className="tnum text-body-sm text-fg-3">
            {study.no}회 · {study.date}
          </p>
          <h2 id="script-title" className="mt-2 break-keep text-h3 text-fg md:text-h2">
            {study.name}
          </h2>
          {art ? <p className="mt-4 max-w-reading break-keep text-body text-fg-1 lg:text-lead">{art.use}</p> : null}
          <p className="mt-4 text-body-sm text-fg-3">
            {v.title}
            <span className="tnum whitespace-nowrap">
              {" "}
              · {v.channel} · {v.duration}
            </span>
          </p>
        </div>
      </section>

      {art ? (
        <section id="script-structure" aria-labelledby="script-structure-title" className="scroll-mt-24 border-t border-line pt-10 md:pt-12">
          <div className="mb-8 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <h2 id="script-structure-title" className="text-title text-fg md:text-h3">
              글의 구조
              <span className="ml-3 text-body-sm font-normal text-fg-3">
                <span className="pointer-coarse:hidden">그림에 마우스를 올려 보세요</span>
                <span className="hidden pointer-coarse:inline">그림을 눌러 보세요</span>
              </span>
            </h2>
            <Link href="/study/script/structures" className="text-body-sm font-semibold text-fg underline decoration-line-hover underline-offset-4 hover:decoration-accent">
              다른 글의 구조 보기
            </Link>
          </div>
          <ScriptStructure key={study.no} art={art} name={study.name} />
          {art.note ? <p className="mt-6 text-body-sm text-fg-3">{art.note}</p> : null}
        </section>
      ) : null}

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
