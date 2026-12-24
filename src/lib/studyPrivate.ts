/**
 * 스터디 비공개 자료(원고 scripts.json · 글의 구조 모음 structures.json · 미감 aesthetics.json)를 읽는 한 곳. 서버에서만 쓴다.
 * 클라이언트 컴포넌트가 이 파일을 가져오면 빌드가 멈춘다(server-only). 자료가 브라우저 묶음에 들어가지 않게 하는 장치다.
 *
 * 저장소가 공개(GitHub public)라서 자료 JSON 은 저장소에 넣지 않는다(2026-12-09).
 * Supabase Storage 비공개 버킷 study-private/<이름>.json 에서 읽는다(서비스 키, 서버 전용).
 * 로컬 src/content/study/<이름>.json 은 .gitignore 이고, 바꾼 뒤 `node scripts/study/upload-scripts.mjs <이름>` 으로 올린다.
 */
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { unstable_cache } from "next/cache";
import type { StudyPost } from "@/lib/studyNew";
import { getSupabase } from "@/lib/supabase";

const STUDY_BUCKET = "study-private";

type StudyName = "scripts" | "structures" | "aesthetics";

/** 버킷에서 바로 읽는다. 실패하면 던진다(던진 오류는 캐시에 남지 않는다) */
async function download<T>(name: StudyName): Promise<T> {
  const db = getSupabase();
  if (!db) throw new Error("supabase 없음");
  const { data, error } = await db.storage.from(STUDY_BUCKET).download(`${name}.json`);
  if (error || !data) throw new Error(`스터디 자료 ${name} 을 못 읽음: ${error?.message ?? "빈 응답"}`);
  return JSON.parse(await data.text()) as T;
}

/** 자료 하나를 10분 캐시로 읽는 함수. 읽지 못하면 null */
export function privateData<T>(name: StudyName): () => Promise<T | null> {
  // 자료의 모양이 바뀌면 아래 번호(v4)를 올려 배포한다. 안 올리면 새 화면이 최대 10분 동안 옛 자료를 그린다
  const cached = unstable_cache(() => download<T>(name), [`study-${name}-v4`], { revalidate: 600, tags: [`study-${name}`] });
  return async () => {
    // 개발 서버: 버킷에 올리기 전에 로컬 파일로 미리 본다(git 에는 없음)
    if (process.env.NODE_ENV === "development") {
      try {
        return JSON.parse(await readFile(path.join(process.cwd(), `src/content/study/${name}.json`), "utf8")) as T;
      } catch {
        // 로컬 파일이 없으면 버킷에서 읽는다
      }
    }
    try {
      return await cached();
    } catch (e) {
      console.error(`[study ${name}]`, e);
      return null;
    }
  };
}

/** 회차로 쌓이는 자료(최신 회차가 맨 앞) */
export function privateStudy<T extends StudyPost>(name: "scripts" | "aesthetics") {
  const read = privateData<T[]>(name);
  const toPosts = (list: T[]): StudyPost[] => list.map(({ no, date }) => ({ no, date }));
  // 새 게시물 표시(studySeen.ts)는 번호와 날짜만 필요하다. 네비가 자주 읽으므로 작은 목록을 따로 캐시한다
  const cachedPosts = unstable_cache(async () => toPosts(await download<T[]>(name)), [`study-${name}-posts-v1`], { revalidate: 600, tags: [`study-${name}`] });

  /** 읽지 못하면 빈 목록 */
  const getAll = async (): Promise<T[]> => (await read()) ?? [];

  /** 회차 번호와 날짜만. 읽지 못하면 빈 목록 */
  async function getPosts(): Promise<StudyPost[]> {
    if (process.env.NODE_ENV === "development") return toPosts(await getAll());
    try {
      return await cachedPosts();
    } catch (e) {
      console.error(`[study ${name}]`, e);
      return [];
    }
  }

  return { getAll, getPosts };
}
