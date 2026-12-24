/**
 * 콘텐츠 스터디 댓글 시험. 실제 DB·로그인을 쓰지 않는다(메모리 DB 로 바꿔 끼운다).
 *
 *   node --test scripts/study/study-comments.test.mjs
 */
import { registerHooks } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

const t = { user: null, canScript: false, db: {}, fail: null };
globalThis.__sc = t;
const dataUrl = (src) => "data:text/javascript," + encodeURIComponent(src);
const STUBS = {
  "server-only": "",
  react: "export const cache = (f) => f;",
  "@/lib/study": "export const getEpisodes = () => [{ no: 9 }];",
  "@/lib/studyScript": "export const getScriptPosts = async () => [{ no: 9 }];",
  "@/lib/studyAesthetic": "export const getAestheticPosts = async () => [{ no: 1 }];",
  "@/lib/studyAccess": "export const getStudyAccess = async () => ({ user: globalThis.__sc.user, canScript: globalThis.__sc.canScript });",
  "@/lib/adminAuth": "export const isAdmin = () => false; export const canEditInsights = () => false;",
  "@/lib/hiddenServices": "export const HIDDEN_SERVICES = {};",
  // supabase-js 가운데 여기서 쓰는 만큼만 흉내 낸다. 댓글은 연결된 글이 없으면 외래 키 오류를 낸다
  "@/lib/supabase": `
    const t = globalThis.__sc;
    const rows = (n) => (t.db[n] ??= []);
    export const getSupabase = () => ({ from: (name) => {
      const where = [];
      const hit = () => rows(name).filter((r) => where.every(([k, v]) => r[k] === v));
      const q = {
        select: () => q, order: () => q,
        eq: (k, v) => (where.push([k, v]), q),
        maybeSingle: async () => ({ data: hit()[0] ?? null, error: null }),
        then: (ok) => ok({ data: hit(), error: null }),
        upsert: async (row, o) => {
          if (t.fail === name) return { error: { message: "fail" } };
          if (!rows(name).some((r) => r[o.onConflict] === row[o.onConflict])) rows(name).push({ ...row });
          return { error: null };
        },
        insert: (row) => ({ select: () => ({ single: async () => {
          if (!rows("community_posts").some((p) => p.id === row.post_id)) return { data: null, error: { message: "fk" } };
          const id = "c" + (rows(name).length + 1);
          rows(name).push({ id, ...row });
          return { data: { id }, error: null };
        } }) }),
      };
      return q;
    } });`,
};
const lib = new URL("../../src/lib/", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in STUBS) return { url: dataUrl(STUBS[specifier]), shortCircuit: true };
    if (specifier.startsWith("@/lib/")) return next(new URL(specifier.slice(6) + ".ts", lib).href, context);
    return next(specifier, context);
  },
});
const { addStudyComment, studyPostId } = await import(new URL("studyComments.ts", lib).href);
const { getComments, getPost } = await import(new URL("communityDb.ts", lib).href);
const { MAX_COMMENT_LEN } = await import(new URL("community.ts", lib).href);

const FREE = { id: "u1", email: "member@example.com", firstName: "회원", plan: "free" };
const reset = (over = {}) => Object.assign(t, { user: FREE, canScript: false, db: {}, fail: null }, over);
const add = (over = {}) => addStudyComment({ kind: "thumb", no: 9, content: "잘 봤습니다", ...over });

test("무료 회원: 썸네일과 미감에는 쓰고, 원고에는 못 쓴다", async () => {
  reset();
  assert.ok((await add()).id);
  assert.ok((await add({ kind: "aesthetic", no: 1 })).id);
  assert.equal((await add({ kind: "script" })).status, 403);
  t.canScript = true;
  assert.ok((await add({ kind: "script" })).id);
});

test("로그아웃·없는 회차·빈 글·긴 글은 거절하고 아무것도 만들지 않는다", async () => {
  reset({ user: null });
  assert.equal((await add()).status, 401);
  t.user = FREE;
  assert.equal((await add({ no: 99 })).status, 404);
  assert.equal((await add({ kind: "aesthetic", no: 9 })).status, 404);
  assert.equal((await add({ content: "   " })).status, 400);
  assert.deepEqual(t.db.community_posts ?? [], []);
  assert.equal((await add({ content: "가".repeat(MAX_COMMENT_LEN + 1) })).status, 400);
  assert.deepEqual(t.db.community_comments ?? [], []);
});

test("연결용 글은 회차마다 하나이고 커뮤니티에는 보이지 않는다", async () => {
  reset();
  await add();
  await add({ content: "두 번째" });
  await add({ kind: "aesthetic", no: 1 });
  assert.equal(t.db.community_boards.length, 1);
  assert.equal(t.db.community_boards[0].is_active, false);
  assert.equal(t.db.community_posts.length, 2);
  assert.ok(t.db.community_posts.every((p) => p.status === "study"));
  assert.equal(await getPost(studyPostId("thumb", 9)), null);
  assert.match(studyPostId("thumb", 9), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("다른 회차의 댓글은 섞이지 않고, 답글은 같은 회차의 댓글에만 단다", async () => {
  reset();
  const { id } = await add();
  assert.equal((await add({ kind: "aesthetic", no: 1, parentId: id })).status, 400);
  assert.ok((await add({ content: "답글", parentId: id })).id);
  assert.deepEqual((await getComments(studyPostId("thumb", 9))).map((c) => c.content), ["잘 봤습니다", "답글"]);
  assert.deepEqual(await getComments(studyPostId("aesthetic", 1)), []);
});

test("연결용 글을 만들지 못하면 댓글도 남기지 않는다", async () => {
  reset({ fail: "community_posts" });
  assert.equal((await add()).status, 500);
  assert.deepEqual(t.db.community_comments ?? [], []);
});
