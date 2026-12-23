/**
 * 팀비블 구매 안내 메일 (소유자 요청 2026-12-22: "팀비블 구매하면 이메일과 메세지로 이 안내가 나가게 해줘")
 * 팀비블 첫 결제가 끝나 멤버십이 열리면 구매자 이메일로 이용 안내를 한 통 보낸다. 매달 갱신 결제에는 보내지 않는다.
 *
 * 안내문은 코드에 두지 않는다. 멤버 단톡방 주소와 참여 코드가 들어 있고 이 저장소는 공개라서,
 * 환경변수 TEAMBIBL_WELCOME_TEXT(소유자가 준 문구 그대로, 여러 줄)에서 읽는다. 문구를 바꾸려면 그 값만 바꾸면 된다.
 * 제목은 TEAMBIBL_WELCOME_SUBJECT 가 있으면 그것, 없으면 안내문의 머리말.
 *
 * 메일은 결제 알림과 같은 Gmail 앱 비밀번호(GMAIL_USER / GMAIL_APP_PASSWORD)로 보낸다.
 * 실패해도 결제 흐름은 막지 않는다(절대 throw 하지 않고 WAIT_MS 까지만 기다린다).
 * 안내가 나가지 못하면 소유자에게 결제 알림 메일로 알려 직접 보낼 수 있게 한다.
 */

import nodemailer from "nodemailer";
import { sendBillingAlert } from "./billingAlert";
import { normalizePhone, sendSolapi, solapiReady, solapiSender } from "./solapi";
import { getSupabase } from "./supabase";
import { parseTeambiblGuide, type TeambiblGuide } from "./teambiblGuide";

const DEFAULT_SUBJECT = "[필독] 팀 비블 이용방법을 안내드리겠습니다.";
const FROM_NAME = "팀비블";
/** 안내 메일이 결제 흐름을 붙잡아 두는 최대 시간. 보통 1~2초면 끝난다 */
const WAIT_MS = 5000;

export type WelcomeResult = "sent" | "not_configured" | "no_email" | "failed";

/** 환경변수의 안내문(줄바꿈만 맞추고 문구는 그대로). 없으면 "" */
export function teambiblWelcomeText(): string {
  return (process.env.TEAMBIBL_WELCOME_TEXT ?? "").replace(/\r\n?/g, "\n").trim();
}

/**
 * 화면(결제 완료·마이페이지)에 띄울 단톡방 주소·참여 코드. 메일과 같은 안내문에서 읽는다. 없으면 null.
 * 멤버만 볼 내용이라 서버에서 멤버십이 유효한 것을 확인한 뒤에만 부른다.
 */
export function teambiblGuide(): TeambiblGuide | null {
  return parseTeambiblGuide(teambiblWelcomeText());
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** 안내문 한 줄 → HTML. 문구는 그대로 두고 주소만 누를 수 있게 한다 */
function lineHtml(line: string): string {
  const out = esc(line).replace(/https?:\/\/[^\s<>()"']+/g, (url) => {
    const tail = /[.,!?]+$/.exec(url)?.[0] ?? "";
    const href = tail ? url.slice(0, -tail.length) : url;
    return `<a href="${href}" style="color:#3182f6">${href}</a>${tail}`;
  });
  return `<div>${out || "&nbsp;"}</div>`;
}

/** 안내 메일의 제목·본문(보내지는 않는다). 안내문이 설정되지 않았으면 null */
export function teambiblWelcomeMail(): { subject: string; text: string; html: string } | null {
  const text = teambiblWelcomeText();
  if (!text) return null;
  const subject = (process.env.TEAMBIBL_WELCOME_SUBJECT ?? "").trim() || DEFAULT_SUBJECT;
  const html = `<div style="font-family:sans-serif;font-size:15px;line-height:1.7;color:#191f28">${text
    .split("\n")
    .map(lineHtml)
    .join("")}</div>`;
  return { subject, text, html };
}

function validEmail(v: string): boolean {
  return v.length <= 254 && /^[^\s@,;<>"']+@[^\s@,;<>"']+\.[^\s@,;<>"']+$/.test(v);
}

async function emailOf(userId: string): Promise<string> {
  try {
    const db = getSupabase();
    if (!db) return "";
    const { data } = await db.from("profiles").select("email").eq("id", userId).maybeSingle();
    return typeof data?.email === "string" ? data.email.trim() : "";
  } catch {
    return "";
  }
}

async function deliver(to: string, mail: { subject: string; text: string; html: string }): Promise<boolean> {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (!user || !pass) {
    console.warn("[teambiblWelcome] GMAIL 미설정 — 안내 메일 생략");
    return false;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user, pass },
      connectionTimeout: WAIT_MS,
      greetingTimeout: WAIT_MS,
      socketTimeout: WAIT_MS,
    });
    const sent = transporter
      .sendMail({ from: `"${FROM_NAME}" <${user}>`, to, subject: mail.subject, text: mail.text, html: mail.html })
      .then(
        () => true,
        (e) => {
          console.error("[teambiblWelcome] 안내 메일 발송 실패:", e);
          return false;
        },
      );
    const timeout = new Promise<boolean>((resolve) => {
      timer = setTimeout(() => resolve(false), WAIT_MS);
    });
    return await Promise.race([sent, timeout]);
  } catch (e) {
    console.error("[teambiblWelcome] 안내 메일 발송 실패:", e);
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const PROBLEM: Record<Exclude<WelcomeResult, "sent">, string> = {
  not_configured: "안내문(TEAMBIBL_WELCOME_TEXT)이 설정되어 있지 않습니다.",
  no_email: "구매자 이메일을 알 수 없습니다.",
  failed: "메일 발송이 실패했거나 제때 끝나지 않았습니다.",
};

/**
 * 팀비블 구매 안내 메일을 구매자에게 보낸다. 절대 throw 하지 않는다.
 * email 이 비어 있으면 profiles 에서 찾는다. quiet 이면(관리자 시험 발송) 실패해도 소유자 알림을 보내지 않는다.
 */
export async function sendTeambiblWelcome(p: {
  userId: string;
  email?: string;
  orderId?: string;
  quiet?: boolean;
}): Promise<WelcomeResult> {
  let result: WelcomeResult = "failed";
  try {
    const mail = teambiblWelcomeMail();
    if (!mail) {
      result = "not_configured";
    } else {
      const to = (p.email ?? "").trim() || (await emailOf(p.userId));
      if (!validEmail(to)) result = "no_email";
      else result = (await deliver(to, mail)) ? "sent" : "failed";
    }
    console.log(`[TEAMBIBL WELCOME] ${result} · 회원 ${p.userId}${p.orderId ? ` · ${p.orderId}` : ""}`);
    if (result !== "sent" && !p.quiet) {
      await sendBillingAlert("팀비블 구매 안내 메일이 나가지 않았습니다", [
        `회원 ID: ${p.userId}`,
        ...(p.orderId ? [`주문번호: ${p.orderId}`] : []),
        `이유: ${PROBLEM[result]}`,
        "",
        "결제와 멤버십은 정상입니다. 이 구매자에게 이용 안내를 직접 보내 주세요.",
      ]);
    }
  } catch (e) {
    console.error("[teambiblWelcome] 안내 발송 처리 실패:", e);
  }
  return result;
}

// ─────────────────────────────────────────────────────────────
// 카카오톡 안내(알림톡). 메일과 같은 때(첫 결제로 멤버십이 열렸을 때) 한 통.
// 본문은 카카오가 승인한 템플릿에 들어 있어 코드에는 문구도 단톡방 주소도 없다.
//   SOLAPI_KAKAO_PFID            솔라피에 연동한 카카오톡 채널 ID
//   SOLAPI_TEAMBIBL_TEMPLATE_ID  승인된 알림톡 템플릿 ID
// 카카오톡으로 받지 못하는 번호면 SOLAPI_SENDER 가 있을 때만 문자로 대신 간다.
// ─────────────────────────────────────────────────────────────

export type KakaoResult = "sent" | "off" | "no_phone" | "failed";

/** 카카오톡 안내를 보낼 설정이 다 있는지. false 면 결제 화면도 휴대폰 번호를 묻지 않는다 */
export function teambiblKakaoReady(): boolean {
  return solapiReady() && !!process.env.SOLAPI_KAKAO_PFID && !!process.env.SOLAPI_TEAMBIBL_TEMPLATE_ID;
}

/** 구매자 휴대폰으로 카카오톡 안내를 보낸다. 절대 throw 하지 않는다. 설정이 없으면 조용히 넘어간다 */
export async function sendTeambiblKakao(p: {
  userId: string;
  phone?: string;
  orderId?: string;
  quiet?: boolean;
}): Promise<KakaoResult> {
  if (!teambiblKakaoReady()) return "off";
  let result: KakaoResult = "failed";
  let reason = "";
  try {
    const to = normalizePhone(p.phone ?? "");
    if (!to) {
      result = "no_phone";
      reason = "구매자 휴대폰 번호를 알 수 없습니다.";
    } else {
      const from = solapiSender();
      const r = await sendSolapi({
        to,
        ...(from ? { from } : {}),
        kakaoOptions: {
          pfId: process.env.SOLAPI_KAKAO_PFID ?? "",
          templateId: process.env.SOLAPI_TEAMBIBL_TEMPLATE_ID ?? "",
          variables: {},
          disableSms: !from,
        },
      });
      result = r.ok ? "sent" : "failed";
      if (!r.ok) reason = r.reason;
    }
    console.log(`[TEAMBIBL KAKAO] ${result} · 회원 ${p.userId}${p.orderId ? ` · ${p.orderId}` : ""}${reason ? ` · ${reason}` : ""}`);
    if (result !== "sent" && !p.quiet) {
      await sendBillingAlert("팀비블 구매 안내 카카오톡이 나가지 않았습니다", [
        `회원 ID: ${p.userId}`,
        ...(p.orderId ? [`주문번호: ${p.orderId}`] : []),
        `이유: ${reason}`,
        "",
        "결제와 멤버십은 정상입니다. 안내 메일은 따로 나갑니다.",
      ]);
    }
  } catch (e) {
    console.error("[teambiblWelcome] 카카오톡 안내 처리 실패:", e);
  }
  return result;
}
