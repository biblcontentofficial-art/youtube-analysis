/**
 * 팀비블 VOD 강의 목록을 Supabase 에 넣는다(supabase/migrations/courses.sql 을 먼저 실행해야 한다).
 *
 * 저장소가 공개라 강의 목록 파일과 영상 ID 는 git 에 넣지 않는다. 이 스크립트는 저장소 밖 폴더를 읽는다.
 *   - lessons_youtube.csv 가 있으면 그것(열: no, week, title, youtube_id, privacy, duration_sec)
 *   - 없으면 curriculum_284675.tsv(열: no, week, title, dur = HH:MM:SS). 이때 영상 ID 는 건드리지 않는다
 *     (새 강의는 비어 있고, 이미 넣은 ID 는 그대로 남는다).
 *
 *   node --env-file=.env.local scripts/courses/import-lessons.mjs --data-dir "<강의 목록 폴더>"
 *   node scripts/courses/import-lessons.mjs --data-dir "<강의 목록 폴더>" --dry-run   DB 없이 읽기만
 *
 * 환경 변수(이름만): SUPABASE_URL(없으면 NEXT_PUBLIC_SUPABASE_URL) · SUPABASE_SERVICE_ROLE_KEY.
 * 영상 ID 는 화면·로그에 찍지 않는다(개수만).
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const COURSE_SLUG = "teambibl";
const COURSE_TITLE = "팀비블 1:1 유튜브 컨설팅 VOD";
const CSV_NAME = "lessons_youtube.csv";
const TSV_NAME = "curriculum_284675.tsv";
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

const args = process.argv.slice(2);
const opt = (k) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : undefined;
};
const dryRun = args.includes("--dry-run");
const dataDir = opt("--data-dir");

if (!dataDir) {
  console.error("사용법: node --env-file=.env.local scripts/courses/import-lessons.mjs --data-dir <폴더> [--dry-run]");
  process.exit(1);
}

/** 따옴표·쉼표·줄바꿈을 지키는 CSV 읽기(RFC 4180) */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

function parseTsv(text) {
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim() !== "")
    .map((l) => l.split("\t"));
}

/** 'HH:MM:SS' 또는 'MM:SS' → 초 */
function toSeconds(s) {
  if (!s) return null;
  const parts = String(s).trim().split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

function toRecords(rows) {
  const [head, ...body] = rows;
  const cols = head.map((h) => h.trim().replace(/^\uFEFF/, "").toLowerCase());
  return body.map((r) => Object.fromEntries(cols.map((c, i) => [c, (r[i] ?? "").trim()])));
}

// ── 1. 파일 읽기 ───────────────────────────────────────────────
const csvPath = path.join(dataDir, CSV_NAME);
const tsvPath = path.join(dataDir, TSV_NAME);
const fromCsv = existsSync(csvPath);
if (!fromCsv && !existsSync(tsvPath)) {
  console.error(`${dataDir} 에 ${CSV_NAME} 도 ${TSV_NAME} 도 없습니다.`);
  process.exit(1);
}
const records = fromCsv
  ? toRecords(parseCsv(readFileSync(csvPath, "utf8")))
  : toRecords(parseTsv(readFileSync(tsvPath, "utf8")));

const problems = [];
const lessons = records.map((r, i) => {
  const no = Number(r.no);
  const week = Number(r.week);
  if (!Number.isInteger(no) || no < 1) problems.push(`${i + 2}행: no 가 숫자가 아님`);
  if (!Number.isInteger(week) || week < 1) problems.push(`${i + 2}행: week 가 숫자가 아님`);
  if (!r.title) problems.push(`${i + 2}행: title 이 비어 있음`);
  const lesson = {
    no,
    week,
    title: r.title,
    duration_sec: fromCsv ? (r.duration_sec ? Number(r.duration_sec) : null) : toSeconds(r.dur),
  };
  if (fromCsv) {
    const id = r.youtube_id || "";
    if (id && !VIDEO_ID.test(id)) problems.push(`${i + 2}행(${no}강): youtube_id 형식이 11자리 영상 ID 가 아님`);
    lesson.youtube_video_id = id || null;
    lesson.privacy = (r.privacy || "").toLowerCase();
  }
  return lesson;
});

const seen = new Set();
for (const l of lessons) {
  if (seen.has(l.no)) problems.push(`강의 번호 ${l.no} 가 두 번 나옴`);
  seen.add(l.no);
}
if (problems.length) {
  console.error("파일에 문제가 있어 멈춥니다:\n- " + problems.join("\n- "));
  process.exit(1);
}

lessons.sort((a, b) => a.no - b.no);
const weeks = [...new Set(lessons.map((l) => l.week))].sort((a, b) => a - b);
const sortInWeek = new Map();
for (const l of lessons) {
  const n = (sortInWeek.get(l.week) ?? 0) + 1;
  sortInWeek.set(l.week, n);
  l.sort = n;
}

const withVideo = lessons.filter((l) => l.youtube_video_id).length;
const privateCount = lessons.filter((l) => l.privacy === "private").length;
console.log(
  `읽음: ${fromCsv ? CSV_NAME : TSV_NAME} · 주차 ${weeks.length}개 · 강의 ${lessons.length}개` +
    (fromCsv ? ` · 영상 ID ${withVideo}개` : " · 영상 ID 없음(기존 값 유지)"),
);
if (privateCount) console.warn(`주의: privacy=private 인 영상 ${privateCount}개는 다른 사람이 재생할 수 없습니다(일부공개로 바꾸세요).`);

if (dryRun) {
  for (const w of weeks) {
    const ls = lessons.filter((l) => l.week === w);
    console.log(`  ${w}주차: ${ls.length}강 (${ls[0].no}~${ls[ls.length - 1].no})`);
  }
  console.log("--dry-run: DB 에 쓰지 않았습니다.");
  process.exit(0);
}

// ── 2. DB 에 넣기 ──────────────────────────────────────────────
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL(또는 NEXT_PUBLIC_SUPABASE_URL)·SUPABASE_SERVICE_ROLE_KEY 가 없습니다. node --env-file=.env.local 로 실행하세요.");
  process.exit(1);
}
const { createClient } = await import("@supabase/supabase-js");
const db = createClient(url, key, { auth: { persistSession: false } });

const now = new Date().toISOString();
{
  const { error } = await db
    .from("courses")
    .upsert({ slug: COURSE_SLUG, title: COURSE_TITLE, published: true, updated_at: now }, { onConflict: "slug" });
  if (error) throw new Error(`courses: ${error.message}`);
}

const { data: sections, error: secErr } = await db
  .from("course_sections")
  .upsert(
    weeks.map((w) => ({ course_slug: COURSE_SLUG, week_no: w, title: `${w}주차`, sort: w })),
    { onConflict: "course_slug,week_no" },
  )
  .select("id, week_no");
if (secErr) throw new Error(`course_sections: ${secErr.message}`);
const sectionId = new Map(sections.map((s) => [s.week_no, s.id]));

const rows = lessons.map((l) => {
  const row = {
    course_slug: COURSE_SLUG,
    section_id: sectionId.get(l.week),
    lesson_no: l.no,
    sort: l.sort,
    title: l.title,
    duration_sec: l.duration_sec,
    updated_at: now,
  };
  // TSV 에는 영상 ID 가 없다. 열을 빼야 이미 넣은 ID 를 null 로 덮지 않는다
  if (fromCsv) row.youtube_video_id = l.youtube_video_id;
  return row;
});
const { error: lesErr } = await db.from("course_lessons").upsert(rows, { onConflict: "course_slug,lesson_no" });
if (lesErr) throw new Error(`course_lessons: ${lesErr.message}`);

const { data: inDb, error: cntErr } = await db
  .from("course_lessons")
  .select("lesson_no, youtube_video_id")
  .eq("course_slug", COURSE_SLUG);
if (cntErr) throw new Error(`확인: ${cntErr.message}`);
const extra = inDb.filter((r) => !seen.has(r.lesson_no)).map((r) => r.lesson_no);
const missingVideo = inDb.filter((r) => !r.youtube_video_id).map((r) => r.lesson_no).sort((a, b) => a - b);

console.log(`넣음: 주차 ${sections.length}개 · 강의 ${rows.length}개. DB 의 ${COURSE_SLUG} 강의 ${inDb.length}개`);
console.log(missingVideo.length ? `영상 ID 가 빈 강의 ${missingVideo.length}개: ${missingVideo.join(", ")}` : "모든 강의에 영상 ID 가 있습니다.");
if (extra.length) console.warn(`파일에 없는데 DB 에 남은 강의 번호: ${extra.join(", ")} (지우려면 SQL Editor 에서 직접)`);
