/**
 * 결제 이상 알림 메일 (소유자 요청 2026-11-20: "다음 결제자부터는 이런 오류가 없게")
 * 2026-04~11 구독 저장 실패가 서버 로그에만 남아 7개월간 아무도 몰랐다. 결제 관련 실패는 소유자 메일로 바로 알린다.
 * 사전예약 폼과 같은 Gmail 앱 비밀번호(GMAIL_USER / GMAIL_APP_PASSWORD)를 쓴다.
 * 알림이 실패해도 결제 흐름은 막지 않는다(절대 throw 하지 않음). 빌링키 같은 비밀값은 메일에 넣지 않는다.
 */

import nodemailer from "nodemailer";

const ALERT_TO = "bibl.content.official@gmail.com";

function esc(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export async function sendBillingAlert(subject: string, lines: string[]): Promise<void> {
  console.error(`[BILLING ALERT] ${subject}\n${lines.join("\n")}`);

  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    console.warn("[billingAlert] GMAIL 미설정 — 알림 메일 생략");
    return;
  }

  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass },
    });
    await transporter.sendMail({
      from: `"비블랩 결제 알림" <${user}>`,
      to: ALERT_TO,
      subject: `[결제 알림] ${subject}`,
      text: lines.join("\n"),
      html: `<div style="font-family:sans-serif;font-size:14px;line-height:1.6">${lines
        .map((l) => `<div>${esc(l) || "&nbsp;"}</div>`)
        .join("")}</div>`,
    });
  } catch (e) {
    console.error("[billingAlert] 알림 메일 발송 실패:", e);
  }
}
