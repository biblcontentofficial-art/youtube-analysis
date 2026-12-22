/**
 * 결제 이상 알림 메일 (소유자 요청 2026-11-20: "다음 결제자부터는 이런 오류가 없게")
 * 2026-04~11 구독 저장 실패가 서버 로그에만 남아 7개월간 아무도 몰랐다. 결제 관련 실패는 소유자 메일로 바로 알린다.
 * 사전예약 폼과 같은 Gmail 앱 비밀번호(GMAIL_USER / GMAIL_APP_PASSWORD)를 쓴다.
 * 알림이 실패해도 결제 흐름은 막지 않는다(절대 throw 하지 않음). 빌링키 같은 비밀값은 메일에 넣지 않는다.
 */

import nodemailer from "nodemailer";
import { normalizePhone, sendSolapi, solapiReady, solapiSender } from "./solapi";

const ALERT_TO = "bibl.content.official@gmail.com";

function esc(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** 소유자에게 메일 한 통. 실패해도 throw 하지 않는다. timeoutMs 를 주면 연결·응답을 그 시간 안에서만 기다린다 */
async function deliver(fromName: string, subject: string, lines: string[], timeoutMs?: number): Promise<boolean> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    console.warn("[billingAlert] GMAIL 미설정 — 알림 메일 생략");
    return false;
  }

  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass },
      ...(timeoutMs ? { connectionTimeout: timeoutMs, greetingTimeout: timeoutMs, socketTimeout: timeoutMs } : {}),
    });
    await transporter.sendMail({
      from: `"${fromName}" <${user}>`,
      to: ALERT_TO,
      subject,
      text: lines.join("\n"),
      html: `<div style="font-family:sans-serif;font-size:14px;line-height:1.6">${lines
        .map((l) => `<div>${esc(l) || "&nbsp;"}</div>`)
        .join("")}</div>`,
    });
    return true;
  } catch (e) {
    console.error("[billingAlert] 알림 메일 발송 실패:", e);
    return false;
  }
}

export async function sendBillingAlert(subject: string, lines: string[]): Promise<void> {
  console.error(`[BILLING ALERT] ${subject}\n${lines.join("\n")}`);
  await deliver("비블랩 결제 알림", `[결제 알림] ${subject}`, lines);
}

// ─────────────────────────────────────────────────────────────
// 결제 발생 알림 (소유자 요청 2026-12-22: "bibllab.com 에서 결제가 발생하면 알려줘")
// 결제가 성공해 payments 에 남길 때마다(첫 결제·갱신 결제 모두) 소유자에게 메일 한 통.
// 제목은 늘 "[결제 발생] "으로 시작한다(메일함 검색·다른 알림 연결의 기준이라 바꾸지 말 것).
// ─────────────────────────────────────────────────────────────

export const PAYMENT_NOTICE_PREFIX = "[결제 발생]";

/** 결제 발생 알림이 결제 흐름을 붙잡아 두는 최대 시간. 보통 1~2초면 끝난다 */
const PAYMENT_NOTICE_WAIT_MS = 5000;

const PLAN_LABELS: Record<string, string> = {
  teambibl: "팀비블 멤버십",
  starter: "Starter 요금제",
  pro: "Pro 요금제",
  business: "Team bibl 요금제",
};

export type PaymentNotice = {
  userId: string;
  plan: string;
  amount: number;
  orderId: string;
  /** 회원 이메일(모르면 비움) */
  email?: string;
  /** 결제 수단(토스 응답의 method 등, 모르면 비움) */
  method?: string;
  paidAt?: Date;
};

const KST_DATETIME = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** 결제 발생 알림 메일의 제목과 본문(보내지는 않는다) */
export function paymentNoticeMail(p: PaymentNotice): { subject: string; lines: string[] } {
  const label = PLAN_LABELS[p.plan] ?? p.plan;
  const won = `${Number(p.amount || 0).toLocaleString("ko-KR")}원`;
  const lines = [
    `${label} 결제가 들어왔습니다.`,
    "",
    `금액: ${won}`,
    `상품: ${label}`,
    `회원: ${p.email ? p.email : "(이메일 없음)"}`,
    `결제 시각: ${KST_DATETIME.format(p.paidAt ?? new Date())} (한국 시간)`,
  ];
  if (p.method) lines.push(`결제 수단: ${p.method}`);
  lines.push(`주문번호: ${p.orderId}`, `회원 ID: ${p.userId}`, "", "결제 내역 전체: https://bibllab.com/admin");
  return { subject: `${PAYMENT_NOTICE_PREFIX} ${label} ${won}`, lines };
}

/**
 * 소유자 휴대폰으로 결제 문자 한 통(소유자 요청 2026-12-22: "결제되면 결제내역이 바로 알림이 왔으면").
 * PAYMENT_NOTICE_PHONE 과 솔라피 키·발신번호가 모두 있을 때만 보낸다. 실패는 로그만 남긴다(메일이 따로 간다)
 */
async function textOwner(p: PaymentNotice): Promise<void> {
  const to = normalizePhone(process.env.PAYMENT_NOTICE_PHONE ?? "");
  const from = solapiSender();
  if (!to || !from || !solapiReady()) return;
  const label = PLAN_LABELS[p.plan] ?? p.plan;
  const won = `${Number(p.amount || 0).toLocaleString("ko-KR")}원`;
  const r = await sendSolapi({ to, from, text: [`[비블랩] ${label} ${won} 결제`, p.email].filter(Boolean).join("\n") });
  if (!r.ok) console.error("[billingAlert] 결제 문자 발송 실패:", r.reason);
}

/**
 * 결제 발생 알림 메일을 보낸다. 절대 throw 하지 않고, 메일이 늦어도 PAYMENT_NOTICE_WAIT_MS 까지만 기다린다
 * (결제 뒤 저장 단계가 메일 때문에 밀리지 않게).
 */
export async function sendPaymentNotice(p: PaymentNotice): Promise<void> {
  try {
    const { subject, lines } = paymentNoticeMail(p);
    console.log(`[PAYMENT NOTICE] ${subject} · ${p.orderId}`);
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      Promise.all([deliver("비블랩 결제 발생", subject, lines, PAYMENT_NOTICE_WAIT_MS), textOwner(p)]).then(() => undefined),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, PAYMENT_NOTICE_WAIT_MS);
      }),
    ]);
    if (timer) clearTimeout(timer);
  } catch (e) {
    console.error("[billingAlert] 결제 발생 알림 실패:", e);
  }
}
