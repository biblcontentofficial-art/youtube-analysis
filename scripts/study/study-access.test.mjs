/**
 * 스터디 열람 권한 시험. 실제 DB·로그인을 쓰지 않는다.
 *
 *   node --test scripts/study/study-access.test.mjs
 */
import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

const t = { user: null, grade: false, mod: false };
globalThis.__access = t;
const dataUrl = (src) => "data:text/javascript," + encodeURIComponent(src);
const STUBS = {
  "server-only": "",
  "@/lib/auth": "export const currentUser = async () => globalThis.__access.user;",
  "@/lib/community": "export const canModerateCommunity = () => globalThis.__access.mod;",
  "@/lib/supabase": `const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { is_teambibl: globalThis.__access.grade } }) };
    export const getSupabase = () => ({ from: () => q });`,
};
registerHooks({
  resolve: (s, c, next) => (s in STUBS ? { url: dataUrl(STUBS[s]), shortCircuit: true } : next(s, c)),
});
const { getStudyAccess } = await import(new URL("../../src/lib/studyAccess.ts", import.meta.url).href);

const can = async (user, over = {}) => {
  Object.assign(t, { grade: false, mod: false }, over, { user: user && { id: "u1", teambibl: false, ...user } });
  return (await getStudyAccess()).canScript;
};

test("로그아웃·무료 회원은 원고 스터디가 닫힘", async () => {
  assert.deepEqual(await can(null), false);
  assert.deepEqual(await can({ plan: "free", sitePlan: "free" }), false);
});

test("유료 요금제는 원고 스터디가 열림", async () => {
  for (const plan of ["starter", "pro", "business"]) assert.deepEqual(await can({ plan, sitePlan: plan }), true, plan);
});

test("팀비블(결제 멤버십 · team 요금제 · 수강생 등급)과 운영진은 원고 스터디가 열림", async () => {
  assert.deepEqual(await can({ plan: "business", sitePlan: "free", teambibl: true }), true);
  assert.deepEqual(await can({ plan: "team", sitePlan: "team" }), true);
  assert.deepEqual(await can({ plan: "free", sitePlan: "free" }, { grade: true }), true);
  assert.deepEqual(await can({ plan: "free", sitePlan: "free" }, { mod: true }), true);
});
