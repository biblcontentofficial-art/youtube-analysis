/**
 * 콘텐츠 스터디 새 게시물 표시(빨간 N) 시험. 실제 Redis·DB·로그인을 쓰지 않는다(모두 가짜로 바꿔 끼운다).
 *
 *   node --test scripts/study/study-new.test.mjs
 */
import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

const t = { episodes: [], scripts: [], aesthetics: [], user: null, canScript: false, canAesthetic: false, store: new Map(), ttl: new Map(), redisCalls: 0, redisDown: false, accessCalls: 0 };
globalThis.__study = t;
const dataUrl = (src) => "data:text/javascript," + encodeURIComponent(src);
const STUBS = {
  "server-only": "",
  "@/lib/study": "export const getEpisodes = () => globalThis.__study.episodes;",
  "@/lib/studyScript": "export const getScriptPosts = async () => globalThis.__study.scripts;",
  "@/lib/studyAesthetic": "export const getAestheticPosts = async () => globalThis.__study.aesthetics;",
  "@/lib/studyAccess": "export const getStudyAccess = async () => { const t = globalThis.__study; t.accessCalls++; return { user: t.user, canScript: t.canScript, canAesthetic: t.canAesthetic }; };",
  "@upstash/redis": `
    const t = globalThis.__study;
    const hit = () => { t.redisCalls++; if (t.redisDown) throw new Error("down"); };
    const members = (k) => [...(t.store.get(k) ?? [])];
    export class Redis {
      async smembers(k) { hit(); return members(k); }
      multi() {
        const ops = [];
        const m = {
          sadd: (k, v) => (ops.push(() => (t.store.set(k, new Set([...members(k), v])), 1)), m),
          expire: (k, s) => (ops.push(() => (t.ttl.set(k, s), 1)), m),
          smembers: (k) => (ops.push(() => members(k)), m),
          exec: async () => { hit(); return ops.map((o) => o()); },
        };
        return m;
      }
    }`,
};
const lib = new URL("../../src/lib/", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in STUBS) return { url: dataUrl(STUBS[specifier]), shortCircuit: true };
    if (specifier.startsWith("@/lib/")) return next(new URL(specifier.slice(6) + ".ts", lib).href, context);
    return next(specifier, context);
  },
});
process.env.UPSTASH_REDIS_REST_URL = "http://test.invalid";
process.env.UPSTASH_REDIS_REST_TOKEN = "test-only";
const { newPostNos } = await import(new URL("studyNew.ts", lib).href);
const { getStudyUnseen } = await import(new URL("studySeen.ts", lib).href);

const kst = (s) => Date.parse(`${s}+09:00`);
const day = (offset) => {
  const d = new Date(Date.now() + 9 * 3_600_000 + offset * 86_400_000);
  return d.toISOString().slice(0, 10).replaceAll("-", ".");
};
function reset(over = {}) {
  Object.assign(t, { episodes: [{ no: 9, date: day(0) }, { no: 8, date: day(-8) }], scripts: [{ no: 9, date: day(0) }], aesthetics: [], user: { id: "u1" }, canScript: true, canAesthetic: false, store: new Map(), ttl: new Map(), redisCalls: 0, redisDown: false, accessCalls: 0 }, over);
}

test("올린 날 포함 3일(한국 시간): 22일 0시부터 24일 끝까지", () => {
  const p = [{ no: 9, date: "2026.12.22" }];
  assert.deepEqual(newPostNos(p, kst("2026-12-21T23:59:59")), []);
  assert.deepEqual(newPostNos(p, kst("2026-12-22T00:00:00")), [9]);
  assert.deepEqual(newPostNos(p, kst("2026-12-24T23:59:59")), [9]);
  assert.deepEqual(newPostNos(p, kst("2026-12-25T00:00:00")), []);
  assert.deepEqual(newPostNos([{ no: 1, date: "이상한 날짜" }]), []);
});

test("유료 회원: 썸네일과 원고를 각각 봐야 모두 사라진다", async () => {
  reset();
  assert.deepEqual(await getStudyUnseen(), { thumb: [9], script: [9], aesthetic: [] });
  assert.deepEqual(await getStudyUnseen({ kind: "thumb", no: 9 }), { thumb: [], script: [9], aesthetic: [] });
  assert.deepEqual(await getStudyUnseen({ kind: "script", no: 9 }), { thumb: [], script: [], aesthetic: [] });
  assert.deepEqual(await getStudyUnseen(), { thumb: [], script: [], aesthetic: [] });
  assert.ok(t.ttl.get("study:seen:u1") >= 3 * 86_400);
});

test("무료 회원에게는 볼 수 없는 원고 회차를 세지 않는다", async () => {
  reset({ canScript: false });
  assert.deepEqual(await getStudyUnseen(), { thumb: [9], script: [], aesthetic: [] });
  assert.deepEqual(await getStudyUnseen({ kind: "thumb", no: 9 }), { thumb: [], script: [], aesthetic: [] });
});

test("한 계정이 봐도 다른 계정에는 그대로 보인다", async () => {
  reset();
  await getStudyUnseen({ kind: "thumb", no: 9 });
  t.user = { id: "u2" };
  assert.deepEqual((await getStudyUnseen()).thumb, [9]);
});

test("새 회차가 둘이면 다 봐야 사라지고, 다음 회차가 올라오면 다시 뜬다", async () => {
  reset({ episodes: [{ no: 9, date: day(0) }, { no: 8, date: day(-1) }], scripts: [] });
  assert.deepEqual((await getStudyUnseen({ kind: "thumb", no: 9 })).thumb, [8]);
  assert.deepEqual((await getStudyUnseen({ kind: "thumb", no: 8 })).thumb, []);
  t.episodes = [{ no: 10, date: day(0) }, ...t.episodes];
  assert.deepEqual((await getStudyUnseen()).thumb, [10]);
});

test("새 회차가 아닌 번호는 적지 않는다", async () => {
  reset();
  await getStudyUnseen({ kind: "thumb", no: 8 });
  await getStudyUnseen({ kind: "thumb", no: 12345 });
  assert.equal(t.store.size, 0);
});

test("새 회차가 없는 날에는 로그인도 Redis 도 읽지 않는다", async () => {
  reset({ episodes: [{ no: 8, date: day(-8) }], scripts: [] });
  assert.deepEqual(await getStudyUnseen(), { thumb: [], script: [], aesthetic: [] });
  assert.equal(t.accessCalls + t.redisCalls, 0);
});

test("로그아웃 방문자는 썸네일 새 회차만, Redis 는 쓰지 않는다", async () => {
  reset({ user: null, canScript: false });
  assert.deepEqual(await getStudyUnseen({ kind: "thumb", no: 9 }), { thumb: [9], script: [], aesthetic: [] });
  assert.equal(t.redisCalls, 0);
});

test("Redis 를 못 읽으면 던진다(라우트가 503, 화면은 N 을 그리지 않는다)", async () => {
  reset({ redisDown: true });
  await assert.rejects(getStudyUnseen());
});

const three = () => [{ no: 3, date: day(0) }, { no: 2, date: day(-1) }, { no: 1, date: day(-2) }];

test("미감: 팀비블 회원에게 가장 새 회차 하나만 세고, 보면 사라진다", async () => {
  reset({ aesthetics: three(), canAesthetic: true });
  assert.deepEqual((await getStudyUnseen()).aesthetic, [3]);
  assert.deepEqual((await getStudyUnseen({ kind: "aesthetic", no: 3 })).aesthetic, []);
  t.aesthetics = [{ no: 4, date: day(0) }, ...t.aesthetics];
  assert.deepEqual((await getStudyUnseen()).aesthetic, [4]);
});

test("미감: 팀비블이 아닌 유료 회원과 로그아웃 방문자에게는 세지도 적지도 않는다", async () => {
  reset({ aesthetics: three() });
  assert.deepEqual(await getStudyUnseen({ kind: "aesthetic", no: 3 }), { thumb: [9], script: [9], aesthetic: [] });
  assert.equal(t.store.size, 0);
  reset({ aesthetics: three(), user: null, canScript: false });
  assert.deepEqual((await getStudyUnseen()).aesthetic, []);
});
