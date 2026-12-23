/**
 * 원고 스터디 자료(유료 회원 전용). 서버에서만 읽는다. 저장 위치와 캐시는 src/lib/studyPrivate.ts.
 */
import "server-only";
import { privateStudy } from "@/lib/studyPrivate";

/** 영상 큰 구성 */
export type ScriptPart = "인트로" | "본론" | "아웃트로";

/** 한 줄의 글 속 역할(fn: 주장·근거·사례·반론 등)과 내용. 옛 자료는 글자만 */
export type ScriptMove = string | { fn: string; text: string };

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
