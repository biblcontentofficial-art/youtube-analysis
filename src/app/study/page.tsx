/**
 * /study 썸네일 스터디. 로그인한 회원 누구나 본다(소유자 요청 2026-12-09).
 * 로그인하지 않았으면 자료를 읽기 전에 입장 안내만 그린다. ?ep=N 으로 회차를 고른다(없으면 최신).
 */
import type { Metadata } from "next";
import { getStudyAccess } from "@/lib/studyAccess";
import { buildTopicHistory, getEpisodes, getTopics, pickByNo } from "@/lib/study";
import { newPostNos } from "@/lib/studyNew";
import StudyComments from "./_components/StudyComments";
import ThumbStudy from "./_components/ThumbStudy";
import { LoginGate } from "./_components/StudyGate";
import { MarkStudySeen } from "./_components/StudyNewBadge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "썸네일 스터디 · 비블 스터디" };

export default async function StudyPage({ searchParams }: { searchParams: { ep?: string | string[] } }) {
  const { user } = await getStudyAccess();
  if (!user) return <LoginGate kind="thumb" />;

  const episodes = getEpisodes();
  const episode = pickByNo(episodes, searchParams.ep);
  if (!episode) return <LoginGate kind="thumb" />;

  return (
    <>
      {newPostNos([episode]).length > 0 && <MarkStudySeen kind="thumb" no={episode.no} />}
      <ThumbStudy
        // 회차가 바뀌면 고른 주제를 비운다
        key={episode.no}
        episode={episode}
        episodes={episodes}
        topics={getTopics()}
        history={buildTopicHistory(episodes)}
        comments={<StudyComments kind="thumb" no={episode.no} user={user} />}
      />
    </>
  );
}
