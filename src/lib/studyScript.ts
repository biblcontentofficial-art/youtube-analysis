/**
 * 원고 스터디 자료(유료 회원 전용). 서버에서만 읽는다. 저장 위치와 캐시는 src/lib/studyPrivate.ts.
 * 자료 원본과 그림을 만드는 곳은 `썸네일,제목/04_스터디/`(scripts/NNN.json, 그림/episodes.py).
 */
import "server-only";
import { privateStudy } from "@/lib/studyPrivate";

/** 그림 요소. 좌표는 그림(viewBox) 기준이다. p = 몇 번째 구간의 것인지(없으면 바탕) */
export type DrawingEl =
  /** 면. dash = 질문이나 의심(점선), key = 이 글의 답(밝은 테두리) */
  | { k: "box"; p?: number; d: string; dash?: boolean; key?: boolean }
  | { k: "wire"; p?: number; d: string; dash?: boolean; sw?: number }
  /** 화살촉과 점 */
  | { k: "dot"; p?: number; d: string }
  /** 보이지 않는 누르는 자리 */
  | { k: "hit"; p?: number; d: string }
  /** in = 면 안의 글자(고르면 색이 뒤집힌다), dim = 흐린 이름표 */
  | { k: "text"; p?: number; x: number; y: number; t: string; s: number; w: number; a: "start" | "middle" | "end"; in?: boolean; dim?: boolean };

export interface Drawing {
  w: number;
  h: number;
  els: DrawingEl[];
}

export interface ScriptArt {
  /** 이 원고에 맞는 글의 구조 이름. '모래시계', '역피라미드' */
  shape: string;
  /** 어떤 영상에 맞는 구조인지 */
  use: string;
  /** '내 원고라면' 예시의 주제 */
  topic: string;
  note?: string;
  /** 답의 위치. marks = 답을 말한 시각(초), ask = 질문만 던진 시각(초), total = 영상 길이(초) */
  claim: { place: "두괄식" | "양괄식" | "중괄식" | "미괄식"; ask?: number; marks: number[]; total: number; text: string };
  /** 설득 방식. '변증법', '귀납법', '문답법'. steps 는 말한 순서대로 */
  way: { name: string; text: string; steps: { name: string; at: string; text: string }[] };
  parts: {
    /** 인트로 · 본론 1 · 아웃트로 */
    at: string;
    /** '0:46~2:55' */
    time: string;
    say: string;
    /** 실제로 한 말 3~4개 */
    points: string[];
    /** 이 구간이 설득하는 방법 */
    how: { name: string; text: string };
    mine: string;
  }[];
  /** 768 이상 화면용과 휴대폰용 */
  wide: Drawing;
  narrow: Drawing;
}

/** 자료에는 구간 기록(beats)처럼 화면에 쓰지 않는 칸도 들어 있다. 여기에는 화면에 쓰는 것만 적는다 */
export interface ScriptStudy {
  no: number;
  date: string;
  name: string;
  video: { id: string; title: string; channel: string; duration: string; views: string; length?: string };
  art?: ScriptArt;
}

const store = privateStudy<ScriptStudy>("scripts");

/** 원고 회차 번호와 날짜. 읽지 못하면 빈 목록 */
export const getScriptPosts = store.getPosts;

/** 최신 회차가 맨 앞. 읽지 못하면 빈 목록(페이지는 PaidGate 를 그린다) */
export const getScriptStudies = store.getAll;
