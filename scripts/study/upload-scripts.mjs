/**
 * 원고 스터디 자료(src/content/study/scripts.json, 유료 회원 전용)를 Supabase Storage 비공개 버킷에 올린다.
 * 저장소가 공개라서 이 JSON 은 git 에 넣지 않는다. 사이트는 src/lib/studyScript.ts 가 이 버킷에서 읽는다(10분 캐시).
 *
 *   node scripts/study/upload-scripts.mjs
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")];
    }),
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const BUCKET = "study-private";
const body = readFileSync("src/content/study/scripts.json");
JSON.parse(body.toString("utf8")); // 깨진 JSON 은 올리지 않는다

const { data: b } = await db.storage.getBucket(BUCKET);
if (!b) {
  const { error } = await db.storage.createBucket(BUCKET, { public: false });
  if (error) throw error;
  console.log(`버킷 ${BUCKET} 만듦(비공개)`);
} else if (b.public) {
  throw new Error(`버킷 ${BUCKET} 이 공개로 되어 있음. 비공개로 바꾼 뒤 다시 실행`);
}
const { error } = await db.storage.from(BUCKET).upload("scripts.json", body, { upsert: true, contentType: "application/json" });
if (error) throw error;
console.log(`올림: ${BUCKET}/scripts.json (${body.length} bytes). 사이트 반영은 최대 10분`);
