/**
 * 원고 스터디 자료(유료 회원 전용). 서버에서만 읽는다.
 * 클라이언트 컴포넌트가 이 파일을 가져오면 빌드가 멈춘다(server-only). 자료가 브라우저 묶음에 들어가지 않게 하는 장치다.
 *
 * 저장소가 공개(GitHub public)라서 자료 JSON 은 저장소에 넣지 않는다(2026-12-09).
 * Supabase Storage 비공개 버킷 study-private/scripts.json 에서 읽는다(서비스 키, 서버 전용).
 * 로컬 src/content/study/scripts.json 은 .gitignore 이고, 바꾼 뒤 `node scripts/study/upload-scripts.mjs` 로 올린다.
 */
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { unstable_cache } from "next/cache";
import { getSupabase } from "@/lib/supabase";

export const STUDY_BUCKET = "study-private";
const SCRIPTS_PATH = "scripts.json";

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

async function loadScriptStudies(): Promise<ScriptStudy[]> {
  const db = getSupabase();
  if (!db) throw new Error("supabase 없음");
  const { data, error } = await db.storage.from(STUDY_BUCKET).download(SCRIPTS_PATH);
  if (error || !data) throw new Error(`원고 스터디 자료를 못 읽음: ${error?.message ?? "빈 응답"}`);
  return JSON.parse(await data.text()) as ScriptStudy[];
}

// 10분 캐시. 실패는 캐시하지 않는다(던진 오류는 저장되지 않음)
const cachedScriptStudies = unstable_cache(loadScriptStudies, ["study-scripts-v1"], {
  revalidate: 600,
  tags: ["study-scripts"],
});

// 새 게시물 표시(studySeen.ts)는 번호와 날짜만 필요하다. 네비가 자주 읽으므로 작은 목록을 따로 캐시한다
const cachedScriptPosts = unstable_cache(
  async () => (await loadScriptStudies()).map(({ no, date }) => ({ no, date })),
  ["study-script-posts-v1"],
  { revalidate: 600, tags: ["study-scripts"] },
);

/** 원고 회차 번호와 날짜. 읽지 못하면 빈 목록 */
export async function getScriptPosts(): Promise<{ no: number; date: string }[]> {
  if (process.env.NODE_ENV === "development") return (await getScriptStudies()).map(({ no, date }) => ({ no, date }));
  try {
    return await cachedScriptPosts();
  } catch (e) {
    console.error("[studyScript]", e);
    return [];
  }
}

/** 최신 회차가 맨 앞. 읽지 못하면 빈 목록(페이지는 PaidGate 를 그린다) */
export async function getScriptStudies(): Promise<ScriptStudy[]> {
  // 개발 서버: 버킷에 올리기 전에 로컬 파일로 미리 본다(sync_bibllab.py 가 만든 파일, git 에는 없음)
  if (process.env.NODE_ENV === "development") {
    try {
      const local = await readFile(path.join(process.cwd(), "src/content/study/scripts.json"), "utf8");
      return JSON.parse(local) as ScriptStudy[];
    } catch {
      // 로컬 파일이 없으면 버킷에서 읽는다
    }
  }
  try {
    return await cachedScriptStudies();
  } catch (e) {
    console.error("[studyScript]", e);
    return [];
  }
}
