/**
 * 결제 발생 알림 시험(실제 메일·DB·결제를 쓰지 않는다. nodemailer 와 Supabase 는 가짜로 바꿔 끼운다).
 *
 *   node --test scripts/billing/payment-notice.test.mjs
 */
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

const sent = []; // 가짜 nodemailer 가 받은 메일
const inserted = []; // 가짜 payments 표에 들어간 행
const state = { mailFails: false, mailHangs: false, insertFails: false, email: "member@example.com" };
globalThis.__paymentNoticeTest = { sent, inserted, state };

const NODEMAILER_STUB = `
const t = globalThis.__paymentNoticeTest;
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
const t = globalThis.__paymentNoticeTest;
export function getSupabase() {
  return {
    from(table) {
      if (table === "payments") {
        return {
          async insert(row) {
            if (t.state.insertFails) return { error: { code: "XX000", message: "boom" } };
            t.inserted.push(row);
            return { error: null };
          },
        };
      }
      if (table === "profiles") {
        const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: t.state.email ? { email: t.state.email } : null }) };
        return q;
      }
      throw new Error("unexpected table " + table);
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

process.env.GMAIL_USER = "sender@example.com";
process.env.GMAIL_APP_PASSWORD = "test-only";

const lib = new URL("../../src/lib/", import.meta.url);
const alert = await import(new URL("billingAlert.ts", lib).href);
const db = await import(new URL("db.ts", lib).href);

function reset() {
  sent.length = 0;
  inserted.length = 0;
  Object.assign(state, { mailFails: false, mailHangs: false, insertFails: false, email: "member@example.com" });
}

test("메일 제목은 '[결제 발생] 상품 금액', 본문에 회원·주문번호·한국 시간", () => {
  const { subject, lines } = alert.paymentNoticeMail({
    userId: "u-1",
    plan: "teambibl",
    amount: 490000,
    orderId: "teambibl_u-1_abc",
    email: "member@example.com",
    method: "카드",
    paidAt: new Date("2026-12-22T03:05:00Z"),
  });
  assert.equal(subject, "[결제 발생] 팀비블 멤버십 490,000원");
  const body = lines.join("\n");
  assert.match(body, /금액: 490,000원/);
  assert.match(body, /회원: member@example\.com/);
  assert.match(body, /주문번호: teambibl_u-1_abc/);
  assert.match(body, /12:05 \(한국 시간\)/);
  assert.match(body, /결제 수단: 카드/);
});

test("모르는 상품 이름은 그대로, 이메일이 없으면 없다고 적는다", () => {
  const { subject, lines } = alert.paymentNoticeMail({ userId: "u", plan: "something", amount: 1000, orderId: "o" });
  assert.equal(subject, "[결제 발생] something 1,000원");
  assert.ok(lines.includes("회원: (이메일 없음)"));
});

test("성공 결제를 저장하면 소유자에게 결제 발생 메일 한 통", async () => {
  reset();
  await db.insertPayment({ userId: "u-1", plan: "teambibl", amount: 490000, orderId: "ord-1", paymentKey: "pk", status: "success", raw: { method: "카드" } });
  assert.equal(inserted.length, 1);
  assert.equal(sent.length, 1);
  const { mail } = sent[0];
  assert.equal(mail.to, "bibl.content.official@gmail.com");
  assert.equal(mail.subject, "[결제 발생] 팀비블 멤버십 490,000원");
  assert.match(mail.text, /회원: member@example\.com/);
  assert.match(mail.text, /주문번호: ord-1/);
});

test("실패한 결제는 결제 발생 메일을 보내지 않는다", async () => {
  reset();
  await db.insertPayment({ userId: "u-1", plan: "pro", amount: 49000, orderId: "ord-2", status: "failed", raw: { code: "REJECT" } });
  assert.equal(inserted.length, 1);
  assert.equal(sent.length, 0);
});

test("이력 저장이 실패해도 결제 발생 메일은 가고(기존 '이력 저장 실패' 알림도 그대로), 결제 흐름은 멈추지 않는다", async () => {
  reset();
  state.insertFails = true;
  await db.insertPayment({ userId: "u-1", plan: "teambibl", amount: 490000, orderId: "ord-3", status: "success" });
  const subjects = sent.map((s) => s.mail.subject);
  assert.deepEqual(subjects, ["[결제 알림] 결제 이력 저장 실패", "[결제 발생] 팀비블 멤버십 490,000원"]);
});

test("메일 서버가 죽어 있어도 throw 하지 않는다", async () => {
  reset();
  state.mailFails = true;
  await db.insertPayment({ userId: "u-1", plan: "teambibl", amount: 490000, orderId: "ord-4", status: "success" });
  assert.equal(inserted.length, 1);
  assert.equal(sent.length, 0);
});

test("메일이 응답하지 않아도 5초 남짓에서 결제 흐름으로 돌아온다", async () => {
  reset();
  state.mailHangs = true;
  const t0 = Date.now();
  await db.insertPayment({ userId: "u-1", plan: "teambibl", amount: 490000, orderId: "ord-5", status: "success" });
  const took = Date.now() - t0;
  assert.ok(took >= 4500 && took < 7000, `took ${took}ms`);
  assert.equal(inserted.length, 1);
});

test("기존 결제 알림(sendBillingAlert) 제목·보내는 이름은 그대로", async () => {
  reset();
  await alert.sendBillingAlert("테스트", ["한 줄"]);
  assert.equal(sent[0].mail.subject, "[결제 알림] 테스트");
  assert.match(sent[0].mail.from, /비블랩 결제 알림/);
  assert.equal(sent[0].opts.connectionTimeout, undefined);
});
