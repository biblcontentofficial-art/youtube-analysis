/**
 * 원고 스터디 자료(유료 회원 전용). 서버에서만 읽는다.
 * 클라이언트 컴포넌트가 이 파일을 가져오면 빌드가 멈춘다(server-only). 자료가 브라우저 묶음에 들어가지 않게 하는 장치다.
 *
 * 저장소가 공개(GitHub public)라서 자료 JSON 은 저장소에 넣지 않는다(2026-12-09).
 * Supabase Storage 비공개 버킷 study-private/scripts.json 에서 읽는다(서비스 키, 서버 전용).
 * 로컬 src/content/study/scripts.json 은 .gitignore 이고, 바꾼 뒤 `node scripts/study/upload-scripts.mjs` 로 올린다.
 */
import "server-only";
import { unstable_cache } from "next/cache";
import { getSupabase } from "@/lib/supabase";

export const STUDY_BUCKET = "study-private";
const SCRIPTS_PATH = "scripts.json";

export interface ScriptBeat {
  /** 시작 시각 '1:02' */
  start: string;
  /** 길이(초) */
  sec: number;
  name: string;
  role: string;
  moves: string[];
}

export interface ScriptStudy {
  no: number;
  date: string;
  name: string;
  lead: string;
  video: { id: string; title: string; channel: string; duration: string; views: string; length?: string };
  note?: string;
  beats: ScriptBeat[];
  /** beats 길이 합(초) */
  total: number;
  loop: { title: string; desc: string; steps: { label: string; desc: string }[] };
  devices: { name: string; desc: string }[];
  frame: {
    title: string;
    desc: string;
    rows: { label: string; slots: string[] }[];
    apply?: { title: string; topic: string; rows: { label: string; text: string }[] };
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

/** 최신 회차가 맨 앞. 읽지 못하면 빈 목록(페이지는 PaidGate 를 그린다) */
export async function getScriptStudies(): Promise<ScriptStudy[]> {
  try {
    return await cachedScriptStudies();
  } catch (e) {
    console.error("[studyScript]", e);
    return [];
  }
}
