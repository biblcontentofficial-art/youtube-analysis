/**
 * 솔라피(SOLAPI) 문자·카카오 알림톡 발송. 서버 전용.
 * 소유자 요청 2026-12-22: "팀비블 구매하면 자동으로 메세지 가게", "결제되면 결제내역이 바로 알림이 왔으면".
 *
 * 환경변수가 없으면 아무것도 보내지 않는다(기능이 꺼진 상태). 값은 소유자가 Vercel 에 직접 넣는다.
 *   SOLAPI_API_KEY / SOLAPI_API_SECRET   솔라피 콘솔의 API 키
 *   SOLAPI_SENDER                        솔라피에 등록한 발신번호(문자, 알림톡 실패 때 대체 문자)
 * 주소·서명·응답 형식은 공식 SDK(solapi-nodejs)와 같다. 전화번호는 로그에 남기지 않는다.
 */
import { createHmac, randomBytes } from "node:crypto";

const SEND_URL = "https://api.solapi.com/messages/v4/send-many/detail";
/** 발송이 결제 흐름을 붙잡아 두는 최대 시간 */
const WAIT_MS = 5000;

export type SolapiResult = { ok: true } | { ok: false; reason: string };

export interface SolapiMessage {
  to: string;
  from?: string;
  text?: string;
  kakaoOptions?: { pfId: string; templateId: string; variables: Record<string, string>; disableSms: boolean };
}

/** 국내 휴대폰 번호를 숫자만 남겨 돌려준다(+82 는 0 으로). 휴대폰 번호가 아니면 "" */
export function normalizePhone(input: unknown): string {
  if (typeof input !== "string" || input.length > 30) return "";
  const digits = input.replace(/[^0-9+]/g, "").replace(/^\+?82(?=0?1)/, "0").replace(/^00/, "0").replace(/\+/g, "");
  return /^01[016789][0-9]{7,8}$/.test(digits) ? digits : "";
}

export function solapiReady(): boolean {
  return !!process.env.SOLAPI_API_KEY && !!process.env.SOLAPI_API_SECRET;
}

export function solapiSender(): string {
  return (process.env.SOLAPI_SENDER ?? "").replace(/[^0-9]/g, "");
}

function authHeader(): string {
  const date = new Date().toISOString();
  const salt = randomBytes(16).toString("hex");
  const signature = createHmac("sha256", process.env.SOLAPI_API_SECRET ?? "").update(date + salt).digest("hex");
  return `HMAC-SHA256 apiKey=${process.env.SOLAPI_API_KEY}, date=${date}, salt=${salt}, signature=${signature}`;
}

type SendResponse = {
  errorCode?: string;
  errorMessage?: string;
  failedMessageList?: { statusCode?: string; statusMessage?: string }[];
};

/** 한 통 보낸다. 절대 throw 하지 않고 WAIT_MS 까지만 기다린다. ok 는 솔라피가 접수했다는 뜻(단말 도착은 콘솔에서 확인) */
export async function sendSolapi(message: SolapiMessage): Promise<SolapiResult> {
  if (!solapiReady()) return { ok: false, reason: "솔라피 키가 설정되어 있지 않습니다" };
  try {
    const res = await fetch(SEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: authHeader() },
      body: JSON.stringify({ messages: [message] }),
      signal: AbortSignal.timeout(WAIT_MS),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => ({}))) as SendResponse;
    if (!res.ok) return { ok: false, reason: `${body.errorCode ?? res.status} ${body.errorMessage ?? ""}`.trim() };
    const failed = body.failedMessageList?.[0];
    if (failed) return { ok: false, reason: `${failed.statusCode ?? ""} ${failed.statusMessage ?? "접수 실패"}`.trim() };
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e instanceof Error && e.name === "TimeoutError" ? "제때 응답하지 않았습니다" : "연결하지 못했습니다" };
  }
}
