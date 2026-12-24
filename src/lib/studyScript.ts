/**
 * 원고 스터디 자료(유료 회원 전용). 서버에서만 읽는다. 저장 위치와 캐시는 src/lib/studyPrivate.ts.
 */
import "server-only";
import { privateStudy } from "@/lib/studyPrivate";

/** 영상 큰 구성 */
export type ScriptPart = "인트로" | "본론" | "아웃트로";

/** 한 줄의 글 속 역할(fn: 주장·근거·사례·반론 등)과 내용. 옛 자료는 글자만 */
export type ScriptMove = string | { fn: string; text: string };

/**
 * 구조 모양(2026-12-24부터): 원고 한 편을 도형으로 그린다. 폭은 말의 넓이(넓은 말 ↔ 구체적인 말),
 * 칸의 놓임새는 본론을 이어 가는 방법이다. 쓰는 법은 04_스터디/글의구조_이론.md
 */
export type ShapeKind =
  /** 인트로: 넓은 말에서 오늘 다룰 1가지로 좁아짐 */
  | "narrow"
  /** 아웃트로: 본론의 구체적인 이야기를 다시 넓힘 */
  | "widen"
  /** 아웃트로: 넓히지 않고 짧게 끊음 */
  | "cut"
  /** 본론: 순서를 바꿔도 되는 나열 */
  | "list"
  /** 본론: 앞이 있어야 뒤가 이해되는 순서(시간 · 원인과 결과 · 질문과 답) */
  | "order"
  /** 본론: 둘을 견주는 대조 */
  | "versus";

/** 모양 안의 칸. ask = 질문 · 의심(점선), answer = 이 원고의 답(흰색) */
export type ShapeCell = string | { t: string; as: "ask" | "answer" };

export interface ShapeBlock {
  /** 인트로 · 본론 1 · 아웃트로. 구간별 흐름의 묶음 이름과 같다 */
  at: string;
  kind: ShapeKind;
  /** 넓은 말(원칙 · 답 · 결론)을 하는 본론 묶음. 폭을 넓게 그린다 */
  wide?: boolean;
  cells: ShapeCell[];
  /** 여기서 어떤 얘기를 했는지 한 줄 */
  say: string;
  points: string[];
  /** 글에서 하는 일 */
  job: string;
}

export interface ScriptShape {
  name: string;
  /** 이 원고가 왜 이 모양인지 */
  why: string;
  map: ShapeBlock[];
}

export interface ScriptBeat {
  /** 인트로·본론·아웃트로 중 어디에 속하는지(2026-12-09부터) */
  part?: ScriptPart;
  /** 본론 안의 묶음 이름('본론 1' 등, sections[].name 과 같음) */
  section?: string;
  /** 전개 방식(시간적 순서 · 공간적 순서 · 원인과 결과 · 비교와 대조 · 문제와 해결 · 분류와 구분) */
  dev?: string[];
  /** 시작 시각 '1:02' */
  start: string;
  /** 길이(초) */
  sec: number;
  name: string;
  role: string;
  moves: ScriptMove[];
}

export interface ScriptStudy {
  no: number;
  date: string;
  name: string;
  lead: string;
  /** lead 를 화살표 단위로 나눈 순서와 덧붙이는 말(2026-12-22부터, 없으면 lead 를 그대로 보여 준다) */
  steps?: string[];
  extra?: string;
  video: { id: string; title: string; channel: string; duration: string; views: string; length?: string };
  note?: string;
  /** note 를 한 줄에 한 가지씩 나눈 목록(2026-12-22부터) */
  notes?: string[];
  /** 큰 구성별 한 줄 요약(2026-12-09부터) */
  parts?: { name: ScriptPart; summary: string; flow?: string[] }[];
  /** 본론 안의 묶음(본론 1~4): 글에서 하는 역할과 순서 */
  sections?: { name: string; title: string; summary: string; flow?: string[]; dev?: string[] }[];
  /** 글의 구조 분석: 진술 방식 · 큰 전개 방식 · 주장 위치 · 바로 쓰기 좋은 주제 */
  structure?: { label: string; value: string; points: string[] }[];
  /** 구조를 그린 모양(2026-12-24부터, 없으면 그리지 않는다) */
  shape?: ScriptShape;
  beats: ScriptBeat[];
  /** beats 길이 합(초) */
  total: number;
  /** 화면에서 뺌(2026-12-09). 옛 자료 호환용 */
  loop?: { title: string; desc: string; steps: { label: string; desc: string }[] };
  /** points(개조식, 2026-12-09부터) 또는 옛 desc(문장) */
  devices?: { name: string; points?: string[]; desc?: string }[];
  frame: {
    title: string;
    desc: string;
    rows: { label: string; slots: string[] }[];
    /** items = text 를 한 줄에 한 가지씩 나눈 목록(2026-12-22부터) */
    apply?: { title: string; topic: string; rows: { label: string; text: string; items?: string[] }[] };
  };
}

const store = privateStudy<ScriptStudy>("scripts");

/** 원고 회차 번호와 날짜. 읽지 못하면 빈 목록 */
export const getScriptPosts = store.getPosts;

/** 최신 회차가 맨 앞. 읽지 못하면 빈 목록(페이지는 PaidGate 를 그린다) */
export const getScriptStudies = store.getAll;
