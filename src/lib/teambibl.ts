/**
 * 팀비블 멤버십(월 490,000원 정기결제, 소유자 결정 2026-12-21) 공용 값과 계산.
 * 서버·클라이언트 어디서나 쓴다(DB·비밀값 없음). 청구 금액은 서버가 이 상수나 DB 의 amount 로만 정한다
 * (화면에서 보낸 금액은 쓰지 않는다). DB 작업과 PG 호출은 src/lib/teambiblBilling.ts.
 *
 * 날짜 규칙
 *   - 이용 기간은 결제한 때부터 한국 달력으로 한 달(1월 31일 → 2월 28일처럼 그 달에 없는 날은 말일).
 *     말일로 줄었던 결제일은 다음 달에 처음 결제한 날로 돌아간다(2월 28일 → 3월 31일, renewedPeriod).
 *   - 다음 결제(next_billing_at)는 기간이 끝나는 날 한국 시간 0시. 결제 크론(매일 01:00 KST)이
 *     기간이 끝나기 전에 청구해서 VOD 가 끊기지 않는다. 성공하면 기간 끝을 한 달 늘린다.
 *   - 갱신 결제가 실패하면 past_due. 결제일부터 GRACE_DAYS 동안 매일 다시 청구하고 그동안 VOD 는 열어 둔다
 *     (사이트 요금제 크론과 같은 3일). 그래도 안 되면 expired.
 */

export const TEAMBIBL_PLAN = "teambibl";
/** 결제 화면(로그인 안 했으면 미들웨어가 로그인 뒤 여기로 돌려보낸다) */
export const TEAMBIBL_CHECKOUT_PATH = "/payment/teambibl";
export const TEAMBIBL_MONTHLY_AMOUNT = 490_000;
export const TEAMBIBL_PRODUCT_NAME = "팀비블 1:1 유튜브 컨설팅 멤버십";
export const TEAMBIBL_ORDER_NAME = `${TEAMBIBL_PRODUCT_NAME} (월간)`;
/** 갱신 결제 실패 뒤 매일 다시 청구하는 기간(일) */
export const TEAMBIBL_GRACE_DAYS = 3;
/** 포트원 결제 주문번호 머리. 환불할 때 토스·포트원을 이걸로 가른다 */
export const TEAMBIBL_PORTONE_ORDER_PREFIX = "teambibl_portone_";

export type MembershipStatus = "active" | "past_due" | "canceled" | "expired";
export type MembershipProvider = "toss" | "portone";

export interface MembershipRow {
  user_id: string;
  status: MembershipStatus;
  amount: number;
  billing_key: string | null;
  provider: MembershipProvider | null;
  customer_key?: string | null;
  started_at: string;
  current_period_end: string | null;
  next_billing_at: string | null;
  canceled_at: string | null;
  fail_count: number;
  updated_at?: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function toMs(v: string | Date | null | undefined): number {
  if (!v) return NaN;
  return v instanceof Date ? v.getTime() : new Date(v).getTime();
}

/** 한국 달력의 날(일)과 그 달의 날 수 */
function kstDayParts(at: string | Date): { day: number; daysInMonth: number } {
  const k = new Date(toMs(at) + KST_OFFSET_MS);
  return {
    day: k.getUTCDate(),
    daysInMonth: new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth() + 1, 0)).getUTCDate(),
  };
}

/**
 * 한국 달력으로 n 달 뒤 같은 시각. 그 달에 같은 날이 없으면 말일.
 * anchorDay 를 주면 from 의 날 대신 그 날(결제일)에 맞춘다(2월 28일 → 3월 31일처럼 말일로 줄었던 결제일을 되돌릴 때).
 */
export function addMonthsKst(from: string | Date, n: number, anchorDay?: number): Date {
  const k = new Date(toMs(from) + KST_OFFSET_MS); // UTC 필드로 한국 시각을 읽는다
  const day = anchorDay ?? k.getUTCDate();
  const target = new Date(
    Date.UTC(k.getUTCFullYear(), k.getUTCMonth() + n, 1, k.getUTCHours(), k.getUTCMinutes(), k.getUTCSeconds(), k.getUTCMilliseconds()),
  );
  const daysInMonth = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, daysInMonth));
  return new Date(target.getTime() - KST_OFFSET_MS);
}

/** 그날 한국 시간 0시 */
export function kstDayStart(at: string | Date): Date {
  const k = new Date(toMs(at) + KST_OFFSET_MS);
  return new Date(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate()) - KST_OFFSET_MS);
}

/** 'YYYY-MM-DD' → 그날 한국 시간 23:59:59. 형식이 틀리면 null */
export function kstEndOfDate(ymd: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const d = new Date(`${ymd}T23:59:59+09:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 첫 결제: 이번 기간 끝(한 달 뒤)과 다음 결제 시각 */
export function firstPeriod(paidAt: Date): { periodEnd: Date; nextBillingAt: Date } {
  const periodEnd = addMonthsKst(paidAt, 1);
  return { periodEnd, nextBillingAt: kstDayStart(periodEnd) };
}

/**
 * 다음 기간을 맞출 결제일(일). 기본은 지난 기간이 끝난 날.
 * 지난 기간 끝이 그 달 말일로 줄어든 날이고(31일 가입 → 2월 28일) 처음 결제한 날이 더 뒤면 처음 결제한 날로 되돌린다.
 * 결제 화면 고지 '매달 31일 (그 달에 같은 날이 없으면 말일)' 과 환불정책 '그 달에 같은 날이 없으면 그 달 말일' 대로
 * 2월 28일 다음은 3월 31일이다(되돌리지 않으면 3월 28일부터 결제일이 28일로 굳는다).
 * 관리자가 끝나는 날을 바꾼 경우(말일이 아닌 날)는 그 날을 따른다.
 */
function billingAnchorDay(prevEnd: string | Date, startedAt: string | Date | null | undefined): number {
  const p = kstDayParts(prevEnd);
  if (startedAt && Number.isFinite(toMs(startedAt))) {
    const s = kstDayParts(startedAt).day;
    if (p.day === p.daysInMonth && s > p.day) return s;
  }
  return p.day;
}

/**
 * 갱신 결제 성공: 지난 기간 끝에서 한 달씩 늘린다(크론이 늦게 돌아도 결제일이 밀리지 않게). 이미 지난 날이면 미래가 될 때까지.
 * startedAt(처음 결제한 때)으로 말일로 줄었던 결제일을 되돌린다(billingAnchorDay).
 */
export function renewedPeriod(
  prevEnd: string | Date | null,
  now: Date,
  startedAt?: string | Date | null,
): { periodEnd: Date; nextBillingAt: Date } {
  if (!Number.isFinite(toMs(prevEnd))) {
    const end = addMonthsKst(now, 1);
    return { periodEnd: end, nextBillingAt: kstDayStart(end) };
  }
  const anchor = billingAnchorDay(prevEnd as string | Date, startedAt);
  let end = addMonthsKst(prevEnd as string | Date, 1, anchor);
  for (let i = 0; i < 24 && end.getTime() <= now.getTime(); i++) end = addMonthsKst(end, 1, anchor);
  return { periodEnd: end, nextBillingAt: kstDayStart(end) };
}

/**
 * 멤버십이 지금 유효한지. 강의실(courseAccess)과 사이트 요금제 판정(auth.ts getPlanAccess)이 이 함수 하나만 쓴다.
 * active·canceled 는 이번 기간 끝까지, past_due 는 기간 끝 + GRACE_DAYS 까지(결제를 다시 시도하는 동안).
 */
export function membershipOpensVod(
  m: { status: string; current_period_end: string | null } | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!m) return false;
  const end = toMs(m.current_period_end);
  if (!Number.isFinite(end)) return false;
  if (m.status === "active" || m.status === "canceled") return end > now;
  if (m.status === "past_due") return end + TEAMBIBL_GRACE_DAYS * DAY_MS > now;
  return false;
}

/**
 * 팀비블 멤버가 사이트 기능(트렌드 서치·콘텐츠 스터디 등)을 쓸 때의 요금제 = 가장 높은 유료 요금제
 * (stripe.ts PLANS.business, 요금제 화면의 TEAM BIBL 카드). 소유자 요청 2026-12-21.
 */
export const TEAMBIBL_SITE_PLAN = "business";

/**
 * 기능을 열 때 쓰는 요금제. 멤버십이 유효하면(membershipOpensVod) TEAMBIBL_SITE_PLAN, 아니면 사이트 요금제 그대로.
 * 관리자(admin)는 더 높아서 그대로 둔다. profiles.plan·subscriptions 는 바꾸지 않는다(사이트 요금제 결제 크론이 그 표로 청구한다).
 */
export function planWithTeambibl(sitePlan: string, teambiblValid: boolean): string {
  if (!teambiblValid || sitePlan === "admin") return sitePlan;
  return TEAMBIBL_SITE_PLAN;
}

/**
 * 새로 결제하면 안 되는 상태: 자동 결제 중(active)이거나, 해지했지만 이번 기간이 남은 경우(해지 취소로 이어 간다).
 * past_due(카드 문제)·expired·기간이 끝난 canceled 는 새 카드로 다시 결제할 수 있다.
 */
export function checkoutBlocked(
  m: { status: string; current_period_end: string | null } | null | undefined,
  now: number = Date.now(),
): "active" | "canceled" | null {
  if (!m) return null;
  if (m.status === "active") return "active";
  if (m.status === "canceled" && toMs(m.current_period_end) > now) return "canceled";
  return null;
}

/** 갱신 결제일(next_billing_at)부터 지난 날 수 */
export function overdueDays(nextBillingAt: string | null, now: number = Date.now()): number {
  const t = toMs(nextBillingAt);
  return Number.isFinite(t) ? (now - t) / DAY_MS : 0;
}

/** 한국 시간 날짜 '2027년 1월 21일'. 없으면 '' */
export function formatKoDay(iso: string | Date | null | undefined): string {
  const t = toMs(iso ?? null);
  if (!Number.isFinite(t)) return "";
  return new Date(t).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric" });
}

/** 한국 시간 '매달 21일' (결제일 안내) */
export function monthlyDayLabel(at: string | Date): string {
  const k = new Date(toMs(at) + KST_OFFSET_MS);
  return `매달 ${k.getUTCDate()}일`;
}

/** 결제일이 29~31일이라 어떤 달에는 그날이 없는지(결제 화면에 '없는 달은 말일'을 붙일 때) */
export function billingDayMayShift(at: string | Date): boolean {
  return new Date(toMs(at) + KST_OFFSET_MS).getUTCDate() >= 29;
}

export const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
