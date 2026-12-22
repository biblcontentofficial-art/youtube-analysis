/**
 * 팀비블 구매 안내 메일 시험(실제 메일·DB 를 쓰지 않는다. nodemailer 와 Supabase 는 가짜로 바꿔 끼운다).
 * 안내문은 운영 환경변수에만 있어서 여기서는 지어낸 문구를 쓴다(진짜 단톡방 주소·코드를 저장소에 두지 않는다).
 *
 *   node --test scripts/billing/teambibl-welcome.test.mjs
 */
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

const sent = [];
const state = { mailFails: false, mailHangs: false, profileEmail: "member@example.com" };
globalThis.__welcomeTest = { sent, state };

const NODEMAILER_STUB = `
const t = globalThis.__welcomeTest;
export default {
  createTransport(opts) {
    return {
      async sendMail(mail) {
        if (t.state.mailHangs) return new Promise(() => {});
        if (t.state.mailFails) throw new Error("smtp down");
        t.sent.push({ opts, mail });
        return { messageId: "x" };
      },
    };
  },
};`;

const SUPABASE_STUB = `
const t = globalThis.__welcomeTest;
export function getSupabase() {
  return {
    from(table) {
      if (table !== "profiles") throw new Error("unexpected table " + table);
      const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: t.state.profileEmail ? { email: t.state.profileEmail } : null }) };
      return q;
    },
  };
}`;

const dataUrl = (src) => "data:text/javascript," + encodeURIComponent(src);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "nodemailer") return { url: dataUrl(NODEMAILER_STUB), shortCircuit: true };
    if (specifier === "./supabase") return { url: dataUrl(SUPABASE_STUB), shortCircuit: true };
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL) {
      const url = new URL(specifier + ".ts", context.parentURL);
      if (existsSync(fileURLToPath(url))) return next(url.href, context);
    }
    return next(specifier, context);
  },
});

const TEXT = [
  "첫 줄 소개입니다.",
  "-----",
  "",
  "[필독] 안내 머리말",
  "",
  "1. 강의 (https://example.com/classroom/a) 접속 후 로그인",
  "2. 단톡방 https://example.com/o/abc (참여 코드 1234) <꼭> 확인 & 변경",
  "",
  "3.  두 칸 띄운 줄, 끝 주소 http://example.com/_x/chat",
].join("\n");

process.env.GMAIL_USER = "sender@example.com";
process.env.GMAIL_APP_PASSWORD = "test-only";
process.env.TEAMBIBL_WELCOME_TEXT = TEXT;
delete process.env.TEAMBIBL_WELCOME_SUBJECT;

const lib = new URL("../../src/lib/", import.meta.url);
const welcome = await import(new URL("teambiblWelcome.ts", lib).href);

function reset() {
  sent.length = 0;
  Object.assign(state, { mailFails: false, mailHangs: false, profileEmail: "member@example.com" });
  process.env.TEAMBIBL_WELCOME_TEXT = TEXT;
  delete process.env.TEAMBIBL_WELCOME_SUBJECT;
}

test("본문은 환경변수 문구 그대로(한 글자도 바꾸지 않는다), 제목은 기본 머리말", () => {
  reset();
  const mail = welcome.teambiblWelcomeMail();
  assert.equal(mail.text, TEXT);
  assert.equal(mail.subject, "[필독] 팀 비블 이용방법을 안내드리겠습니다.");
});

test("윈도 줄바꿈과 앞뒤 빈 줄만 정리한다", () => {
  reset();
  process.env.TEAMBIBL_WELCOME_TEXT = "\r\n" + TEXT.replace(/\n/g, "\r\n") + "\r\n\r\n";
  assert.equal(welcome.teambiblWelcomeMail().text, TEXT);
});

test("HTML 은 줄마다 그대로, 주소만 링크(괄호·뒤 글자는 링크에 넣지 않는다), 특수문자는 이스케이프", () => {
  reset();
  const { html } = welcome.teambiblWelcomeMail();
  assert.match(html, /\(<a href="https:\/\/example\.com\/classroom\/a"[^>]*>https:\/\/example\.com\/classroom\/a<\/a>\) 접속 후 로그인/);
  assert.match(html, /<a href="https:\/\/example\.com\/o\/abc"[^>]*>https:\/\/example\.com\/o\/abc<\/a> \(참여 코드 1234\) &lt;꼭&gt; 확인 &amp; 변경/);
  assert.match(html, /<a href="http:\/\/example\.com\/_x\/chat"[^>]*>http:\/\/example\.com\/_x\/chat<\/a><\/div>/);
  assert.match(html, /<div>3\.  두 칸 띄운 줄/);
  assert.equal(html.split("<div>&nbsp;</div>").length - 1, 3);
  // 태그를 걷어 내면 본문과 같다
  const plain = html
    .replace(/^<div[^>]*>/, "")
    .replace(/<\/div>$/, "")
    .split("</div>")
    .filter((_, i, a) => i < a.length - 1)
    .map((l) => l.replace(/^<div>/, "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&"))
    .join("\n");
  assert.equal(plain, TEXT);
});

test("구매자 이메일로 한 통, 보내는 이름 '팀비블'", async () => {
  reset();
  const r = await welcome.sendTeambiblWelcome({ userId: "u-1", email: "buyer@example.com", orderId: "ord-1" });
  assert.equal(r, "sent");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].mail.to, "buyer@example.com");
  assert.equal(sent[0].mail.from, '"팀비블" <sender@example.com>');
  assert.equal(sent[0].mail.text, TEXT);
  assert.equal(sent[0].mail.subject, "[필독] 팀 비블 이용방법을 안내드리겠습니다.");
});

test("이메일을 안 넘기면 profiles 에서 찾는다", async () => {
  reset();
  const r = await welcome.sendTeambiblWelcome({ userId: "u-1" });
  assert.equal(r, "sent");
  assert.equal(sent[0].mail.to, "member@example.com");
});

test("제목 환경변수가 있으면 그것을 쓴다", async () => {
  reset();
  process.env.TEAMBIBL_WELCOME_SUBJECT = "다른 제목";
  await welcome.sendTeambiblWelcome({ userId: "u-1", email: "buyer@example.com" });
  assert.equal(sent[0].mail.subject, "다른 제목");
});

test("안내문이 설정되지 않았으면 구매자에게 보내지 않고 소유자에게 알린다", async () => {
  reset();
  delete process.env.TEAMBIBL_WELCOME_TEXT;
  const r = await welcome.sendTeambiblWelcome({ userId: "u-1", email: "buyer@example.com", orderId: "ord-2" });
  assert.equal(r, "not_configured");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].mail.to, "bibl.content.official@gmail.com");
  assert.equal(sent[0].mail.subject, "[결제 알림] 팀비블 구매 안내 메일이 나가지 않았습니다");
  assert.match(sent[0].mail.text, /주문번호: ord-2/);
});

test("이메일이 없거나 이상하면 보내지 않고 소유자에게 알린다(주소 여러 개·줄바꿈 끼워 넣기 차단)", async () => {
  for (const bad of ["", "not-an-email", "a@b.com, c@d.com", "a@b.com\nBcc: x@y.com"]) {
    reset();
    state.profileEmail = "";
    const r = await welcome.sendTeambiblWelcome({ userId: "u-1", email: bad });
    assert.equal(r, "no_email", JSON.stringify(bad));
    assert.deepEqual(sent.map((s) => s.mail.to), ["bibl.content.official@gmail.com"]);
  }
});

test("메일 서버가 죽어 있어도 throw 하지 않는다", async () => {
  reset();
  state.mailFails = true;
  const r = await welcome.sendTeambiblWelcome({ userId: "u-1", email: "buyer@example.com" });
  assert.equal(r, "failed");
  assert.equal(sent.length, 0);
});

test("quiet(관리자 시험 발송)이면 실패해도 소유자 알림을 보내지 않는다", async () => {
  reset();
  delete process.env.TEAMBIBL_WELCOME_TEXT;
  const r = await welcome.sendTeambiblWelcome({ userId: "u-1", email: "buyer@example.com", quiet: true });
  assert.equal(r, "not_configured");
  assert.equal(sent.length, 0);
});

test("메일이 응답하지 않아도 5초 남짓에서 돌아온다", async () => {
  reset();
  state.mailHangs = true;
  const t0 = Date.now();
  const r = await welcome.sendTeambiblWelcome({ userId: "u-1", email: "buyer@example.com", quiet: true });
  const took = Date.now() - t0;
  assert.equal(r, "failed");
  assert.ok(took >= 4500 && took < 7000, `took ${took}ms`);
});
