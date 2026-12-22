/**
 * 비블 스터디(/study) 자료와 타입.
 * 자료는 워크스페이스 `썸네일,제목/04_스터디/sync_bibllab.py` 가 src/content/study/ 로 옮긴다(여기서 직접 고치지 않는다).
 * 원고 스터디 자료는 이 파일에서 읽지 않는다. 유료 회원에게만 보여야 해서 서버 전용 파일(studyScript.ts)에 둔다.
 */
import episodesJson from "@/content/study/episodes.json";
import topicsJson from "@/content/study/topics.json";

export interface StudyTopic {
  topic: string;
  slug: string;
}

export interface StudyUse {
  topic: string;
  slug: string;
  kind: string;
  line1: string;
  line2: string;
  line3?: string;
  title: string;
  shot: string;
}

export interface StudyHow {
  label: string;
  desc: string;
  orig: string;
  apply: string;
  /** 제목처럼 긴 문장이라 작게 쓰는 행 */
  plain?: boolean;
}

export interface StudyVideo {
  /** 유튜브 영상 ID(썸네일을 누르면 재생). 원고 자료에서 가져온다 */
  id?: string;
  title: string;
  channel: string;
  subs: string;
  published: string;
  duration: string;
  views: string;
  subRatio: string;
  channelRatio: string;
  copy: string;
  alt: string;
}

export interface StudyEpisode {
  no: number;
  date: string;
  structure: string;
  lead: string;
  video: StudyVideo;
  how: StudyHow[];
  reference: string;
  uses: StudyUse[];
  /** public/study/NNN.jpg */
  image: string;
  /** 채널 프로필 사진 public/study/ch/NNN.jpg */
  avatar?: string;
}

/** 주제 하나가 회차마다 어떻게 쓰였는지(주제를 눌렀을 때 보여 준다) */
export interface TopicHistoryItem {
  no: number;
  structure: string;
  use: StudyUse;
}

/** 최신 회차가 맨 앞 */
export function getEpisodes(): StudyEpisode[] {
  return episodesJson as StudyEpisode[];
}

export function getTopics(): StudyTopic[] {
  return topicsJson as StudyTopic[];
}

/** 썸네일 문구 줄(둘 또는 셋) */
export function copyLines(use: Pick<StudyUse, "line1" | "line2" | "line3">): string[] {
  return [use.line1, use.line2, use.line3].filter((l): l is string => !!l);
}

/** 주제 slug → 회차별 예시(최신 회차부터) */
export function buildTopicHistory(episodes: StudyEpisode[]): Record<string, TopicHistoryItem[]> {
  const out: Record<string, TopicHistoryItem[]> = {};
  for (const ep of episodes) {
    for (const use of ep.uses) {
      (out[use.slug] ??= []).push({ no: ep.no, structure: ep.structure, use });
    }
  }
  return out;
}

/** ?ep= 값으로 회차를 고른다. 없거나 틀리면 최신 회차 */
export function pickByNo<T extends { no: number }>(list: T[], ep: string | string[] | undefined): T | undefined {
  const no = Number(Array.isArray(ep) ? ep[0] : ep);
  return list.find((e) => e.no === no) ?? list[0];
}
