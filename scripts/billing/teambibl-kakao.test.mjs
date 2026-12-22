/**
 * 팀비블 구매 안내 카카오톡(알림톡)·결제 문자 시험. 실제 발송·메일·DB 를 쓰지 않는다(fetch·nodemailer·Supabase 를 가짜로 바꿔 끼운다).
 *
 *   node --test scripts/billing/teambibl-kakao.test.mjs
 */
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createHmac } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";

const mails = [];
globalThis.__kakaoTest = { mails };
const dataUrl = (src) => "data:text/javascript," + encodeURIComponent(src);
const NODEMAILER_STUB = `export default { createTransport: () => ({ sendMail: async (m) => { globalThis.__kakaoTest.mails.push(m); } }) };`;
const SUPABASE_STUB = `export function getSupabase() { return null; }`;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "nodemailer") return { url: dataUrl(NODEMAILER_STUB), shortCircuit: true };
    if (specifier === "./supabase") return { url: dataUrl(SUPABASE_STUB), shortCircuit: true };
    if (specifier.startsWith("./") && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL) {
      const url = new URL(specifier + ".ts", context.parentURL);
      if (existsSync(fileURLToPath(url))) return next(url.href, context);
    }
    return next(specifier, context);
  },
});

const calls = [];
let reply = () => new Response(JSON.stringify({ failedMessageList: [], groupInfo: {} }), { status: 200 });
globalThis.fetch = async (url, init) => {
  calls.push({ url: String(url), init, body: JSON.parse(init.body) });
  return reply(init);
};

const lib = new URL("../../src/lib/", import.meta.url);
const { normalizePhone } = await import(new URL("solapi.ts", lib).href);
const { sendTeambiblKakao, teambiblKakaoReady } = await import(new URL("teambiblWelcome.ts", lib).href);
const { sendPaymentNotice } = await import(new URL("billingAlert.ts", lib).href);

function reset(env = {}) {
  calls.length = 0;
  mails.length = 0;
  reply = () => new Response(JSON.stringify({ failedMessageList: [], groupInfo: {} }), { status: 200 });
  const base = {
    GMAIL_USER: "sender@example.com", GMAIL_APP_PASSWORD: "test-only",
    SOLAPI_API_KEY: "key", SOLAPI_API_SECRET: "secret", SOLAPI_SENDER: "02-000-0000",
    SOLAPI_KAKAO_PFID: "PF1", SOLAPI_TEAMBIBL_TEMPLATE_ID: "KA1", PAYMENT_NOTICE_PHONE: "010-1111-2222",
  };
  for (const [k, v] of Object.entries({ ...base, ...env })) v === null ? delete process.env[k] : (process.env[k] = v);
}
const order = { userId: "u-1", orderId: "ord-1" };

test("휴대폰 번호만 받아들인다", () => {
  for (const [a, b] of [["010-1234-5678", "01012345678"], ["+82 10 1234 5678", "01012345678"], ["82 010-1234-5678", "01012345678"], ["0111234567", "0111234567"], ["02-123-4567", ""], ["", ""], ["010123", ""], [null, ""], ["1".repeat(40), ""]])
    assert.equal(normalizePhone(a), b, String(a));
});

test("알림톡 한 통: 받는 번호·채널·템플릿, 서명은 공식 SDK 와 같은 방식", async () => {
  reset();
  assert.equal(await sendTeambiblKakao({ ...order, phone: "010-1234-5678" }), "sent");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.solapi.com/messages/v4/send-many/detail");
  assert.deepEqual(calls[0].body.messages, [{ to: "01012345678", from: "020000000", kakaoOptions: { pfId: "PF1", templateId: "KA1", variables: {}, disableSms: false } }]);
  const m = /^HMAC-SHA256 apiKey=key, date=(\S+), salt=([0-9a-f]{32}), signature=([0-9a-f]{64})$/.exec(calls[0].init.headers.Authorization);
  assert.ok(m);
  assert.equal(m[3], createHmac("sha256", "secret").update(m[1] + m[2]).digest("hex"));
  assert.equal(mails.length, 0);
});

test("발신번호가 없으면 대체 문자를 끈다", async () => {
  reset({ SOLAPI_SENDER: null });
  await sendTeambiblKakao({ ...order, phone: "01012345678" });
  assert.equal(calls[0].body.messages[0].kakaoOptions.disableSms, true);
  assert.ok(!("from" in calls[0].body.messages[0]));
});

test("설정이 하나라도 없으면 조용히 꺼져 있다(발송도 소유자 알림도 없음)", async () => {
  for (const k of ["SOLAPI_API_KEY", "SOLAPI_API_SECRET", "SOLAPI_KAKAO_PFID", "SOLAPI_TEAMBIBL_TEMPLATE_ID"]) {
    reset({ [k]: null });
    assert.equal(teambiblKakaoReady(), false);
    assert.equal(await sendTeambiblKakao({ ...order, phone: "01012345678" }), "off");
    assert.equal(calls.length + mails.length, 0);
  }
});

test("번호가 없거나 접수가 거절되면 소유자에게 이유를 알리고, 번호는 적지 않는다", async () => {
  reset();
  assert.equal(await sendTeambiblKakao({ ...order, phone: "" }), "no_phone");
  assert.equal(calls.length, 0);
  assert.equal(mails.length, 1);
  reset();
  reply = () => new Response(JSON.stringify({ failedMessageList: [{ statusCode: "3040", statusMessage: "등록되지 않은 발신번호입니다." }] }), { status: 200 });
  assert.equal(await sendTeambiblKakao({ ...order, phone: "01012345678" }), "failed");
  assert.match(mails[0].text, /3040 등록되지 않은 발신번호/);
  assert.doesNotMatch(mails[0].text, /01012345678/);
});

test("솔라피가 죽어 있거나 키가 틀려도 throw 하지 않는다", async () => {
  reset();
  reply = () => { throw new Error("down"); };
  assert.equal(await sendTeambiblKakao({ ...order, phone: "01012345678" }), "failed");
  reset();
  reply = () => new Response(JSON.stringify({ errorCode: "InvalidAPIKey", errorMessage: "x" }), { status: 401 });
  assert.equal(await sendTeambiblKakao({ ...order, phone: "01012345678", quiet: true }), "failed");
  assert.equal(mails.length, 0);
});

test("결제 발생: 소유자에게 메일과 문자가 함께 간다", async () => {
  reset();
  await sendPaymentNotice({ ...order, plan: "teambibl", amount: 490000, email: "buyer@example.com" });
  assert.equal(mails.length, 1);
  assert.deepEqual(calls[0].body.messages, [{ to: "01011112222", from: "020000000", text: "[비블랩] 팀비블 멤버십 490,000원 결제\nbuyer@example.com" }]);
});

test("문자 설정이 없거나 실패해도 결제 메일은 그대로 간다", async () => {
  reset({ PAYMENT_NOTICE_PHONE: null });
  await sendPaymentNotice({ ...order, plan: "teambibl", amount: 490000 });
  assert.equal(mails.length, 1);
  assert.equal(calls.length, 0);
  reset();
  reply = () => { throw new Error("down"); };
  await sendPaymentNotice({ ...order, plan: "teambibl", amount: 490000 });
  assert.equal(mails.length, 1);
});
