/**
 * 스터디 비공개 자료를 Supabase Storage 비공개 버킷에 올린다. scripts = 원고, structures = 글의 구조 모음(유료 회원), aesthetics = 미감(로그인 회원).
 * 저장소가 공개라서 이 JSON 은 git 에 넣지 않는다. 사이트는 src/lib/studyPrivate.ts 가 이 버킷에서 읽는다(10분 캐시).
 *
 *   node scripts/study/upload-scripts.mjs [scripts|structures|aesthetics]   (안 적으면 scripts)
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const NAME = process.argv[2] ?? "scripts";
if (!["scripts", "structures", "aesthetics"].includes(NAME)) throw new Error(`모르는 자료: ${NAME}`);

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
const body = readFileSync(`src/content/study/${NAME}.json`);
JSON.parse(body.toString("utf8")); // 깨진 JSON 은 올리지 않는다

const { data: b } = await db.storage.getBucket(BUCKET);
if (!b) {
  const { error } = await db.storage.createBucket(BUCKET, { public: false });
  if (error) throw error;
  console.log(`버킷 ${BUCKET} 만듦(비공개)`);
} else if (b.public) {
  throw new Error(`버킷 ${BUCKET} 이 공개로 되어 있음. 비공개로 바꾼 뒤 다시 실행`);
}
const { error } = await db.storage.from(BUCKET).upload(`${NAME}.json`, body, { upsert: true, contentType: "application/json" });
if (error) throw error;
console.log(`올림: ${BUCKET}/${NAME}.json (${body.length} bytes). 사이트 반영은 최대 10분`);
