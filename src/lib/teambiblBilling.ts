/**
 * 팀비블 멤버십 결제·DB 작업(서버 전용). 사이트 요금제(subscriptions · profiles.plan)는 건드리지 않는다.
 *
 *   첫 결제   /api/teambibl/toss/confirm · /api/teambibl/portone/confirm → loadCheckoutState → withCheckoutLock
 *             → chargeToss/chargePortone → payments 기록 → activateAfterFirstCharge
 *   매달 결제 /api/cron/billing → runTeambiblBilling
 *   해지·재개 /api/teambibl/membership(회원) · /api/admin/teambibl/membership(관리자)
 *   환불      /api/admin/teambibl/membership action=refund → refundTeambiblPayment(멤버십만 끝낸다)
 *
 * 금액은 TEAMBIBL_MONTHLY_AMOUNT 상수(첫 결제)나 DB 의 amount(갱신)만 쓴다. 화면에서 온 금액은 받지 않는다.
 * 결제 이력은 payments(plan = 'teambibl'). 돈이 오간 뒤 DB 저장이 실패하면 소유자에게 메일(sendBillingAlert).
 * 빌링키 같은 비밀값은 로그·메일에 넣지 않는다.
 */
import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { getSupabase } from "@/lib/supabase";
import { insertPayment } from "@/lib/db";
import { sendBillingAlert } from "@/lib/billingAlert";
import { PORTONE_API_SECRET } from "@/lib/portone";
import {
  TEAMBIBL_GRACE_DAYS,
  TEAMBIBL_MONTHLY_AMOUNT,
  TEAMBIBL_ORDER_NAME,
  TEAMBIBL_PLAN,
  TEAMBIBL_PORTONE_ORDER_PREFIX,
  checkoutBlocked,
  firstPeriod,
  kstDayStart,
  overdueDays,
  renewedPeriod,
  won,
  type MembershipProvider,
  type MembershipRow,
  type MembershipStatus,
} from "@/lib/teambibl";

type Db = NonNullable<ReturnType<typeof getSupabase>>;
type Raw = Record<string, unknown>;

export type ChargeResult =
  | { ok: true; paymentKey: string; raw: Raw }
  | { ok: false; message: string; raw: Raw; uncertain?: boolean };

const MEMBERSHIP_COLUMNS =
  "user_id,status,amount,billing_key,provider,customer_key,started_at,current_period_end,next_billing_at,canceled_at,fail_count";

const TOSS_API = "https://api.tosspayments.com/v1";
const PORTONE_API = "https://api.portone.io";

function tossAuthHeader(): string | null {
  const secret = process.env.TOSS_SECRET_KEY || "";
  if (!secret) return null;
  return `Basic ${Buffer.from(`${secret}:`).toString("base64")}`;
}

/** 한국 날짜 'YYYYMMDD'(갱신 주문번호용, 같은 날 두 번 청구되지 않게) */
function kstYmd(d: Date): string {
  return new Date(d.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, "");
}

/** DB amount 가 이상하면 상수로(0원·음수·터무니없는 값으로 청구하지 않게) */
function chargeAmountOf(m: { amount: number | null | undefined }): number {
  const a = Number(m.amount);
  return Number.isInteger(a) && a >= 1000 && a <= 10_000_000 ? a : TEAMBIBL_MONTHLY_AMOUNT;
}

// ─────────────────────────────────────────────────────────────
// PG 호출
// ─────────────────────────────────────────────────────────────

/** 토스 카드 등록 인증 키 → 빌링키 */
export async function tossIssueBillingKey(
  authKey: string,
  customerKey: string,
): Promise<{ ok: true; billingKey: string } | { ok: false; raw: Raw }> {
  const auth = tossAuthHeader();
  if (!auth) return { ok: false, raw: { message: "TOSS_SECRET_KEY not set" } };
  const res = await fetch(`${TOSS_API}/billing/authorizations/issue`, {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({ authKey, customerKey }),
  });
  const data = (await res.json().catch(() => ({}))) as Raw;
  if (!res.ok || typeof data.billingKey !== "string") return { ok: false, raw: data };
  return { ok: true, billingKey: data.billingKey };
}

/** 토스 빌링키로 청구. 주문번호를 멱등 키로 같이 보내 같은 주문이 두 번 청구되지 않게 한다 */
export async function chargeToss(p: {
  billingKey: string;
  customerKey: string;
  amount: number;
  orderId: string;
  customerEmail?: string;
  customerName?: string;
}): Promise<ChargeResult> {
  const auth = tossAuthHeader();
  if (!auth) return { ok: false, message: "TOSS_SECRET_KEY not set", raw: {} };
  try {
    const res = await fetch(`${TOSS_API}/billing/${encodeURIComponent(p.billingKey)}`, {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/json", "Idempotency-Key": p.orderId },
      body: JSON.stringify({
        customerKey: p.customerKey,
        amount: p.amount,
        orderId: p.orderId,
        orderName: TEAMBIBL_ORDER_NAME,
        customerEmail: p.customerEmail || undefined,
        customerName: p.customerName || undefined,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Raw;
    if (!res.ok || typeof data.paymentKey !== "string") {
      return { ok: false, message: String(data.message ?? res.statusText ?? "결제 실패"), raw: data };
    }
    return { ok: true, paymentKey: data.paymentKey, raw: data };
  } catch (e) {
    // 요청이 PG 에 닿았는지 모른다(청구됐을 수 있음). 부른 쪽이 소유자에게 알린다
    return { ok: false, message: String(e), raw: {}, uncertain: true };
  }
}

/** 포트원 빌링키로 청구. paymentId 가 곧 주문번호(포트원이 같은 paymentId 를 두 번 받지 않는다) */
export async function chargePortone(p: {
  billingKey: string;
  paymentId: string;
  amount: number;
  customer: { id: string; name?: string; email?: string; phoneNumber?: string };
}): Promise<ChargeResult> {
  if (!PORTONE_API_SECRET) return { ok: false, message: "PORTONE_API_SECRET not set", raw: {} };
  try {
    const res = await fetch(`${PORTONE_API}/payments/${encodeURIComponent(p.paymentId)}/billing-key`, {
      method: "POST",
      headers: { Authorization: `PortOne ${PORTONE_API_SECRET}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        billingKey: p.billingKey,
        orderName: TEAMBIBL_ORDER_NAME,
        amount: { total: p.amount },
        currency: "KRW",
        customer: {
          id: p.customer.id,
          name: { full: p.customer.name || "고객" },
          email: p.customer.email || undefined,
          phoneNumber: p.customer.phoneNumber || undefined,
        },
      }),
    });
    const data = (await res.json().catch(() => ({}))) as Raw;
    if (!res.ok) return { ok: false, message: String(data.message ?? res.statusText ?? "결제 실패"), raw: data };
    return { ok: true, paymentKey: p.paymentId, raw: data };
  } catch (e) {
    return { ok: false, message: String(e), raw: {}, uncertain: true };
  }
}

async function cancelToss(paymentKey: string, reason: string, amount: number): Promise<{ ok: true; raw: Raw } | { ok: false; message: string; raw: Raw }> {
  const auth = tossAuthHeader();
  if (!auth) return { ok: false, message: "TOSS_SECRET_KEY 가 없습니다", raw: {} };
  const res = await fetch(`${TOSS_API}/payments/${encodeURIComponent(paymentKey)}/cancel`, {
    method: "POST",
    headers: { Authorization: auth, "Content-Type": "application/json" },
    body: JSON.stringify({ cancelReason: reason, cancelAmount: amount }),
  });
  const data = (await res.json().catch(() => ({}))) as Raw;
  if (!res.ok) return { ok: false, message: String(data.message ?? res.statusText), raw: data };
  return { ok: true, raw: data };
}

async function cancelPortone(paymentId: string, reason: string, amount: number): Promise<{ ok: true; raw: Raw } | { ok: false; message: string; raw: Raw }> {
  if (!PORTONE_API_SECRET) return { ok: false, message: "PORTONE_API_SECRET 이 없습니다", raw: {} };
  const res = await fetch(`${PORTONE_API}/payments/${encodeURIComponent(paymentId)}/cancel`, {
    method: "POST",
    headers: { Authorization: `PortOne ${PORTONE_API_SECRET}`, "Content-Type": "application/json" },
    body: JSON.stringify({ reason, amount }),
  });
  const data = (await res.json().catch(() => ({}))) as Raw;
  if (!res.ok) return { ok: false, message: String(data.message ?? res.statusText), raw: data };
  return { ok: true, raw: data };
}

// ─────────────────────────────────────────────────────────────
// 멤버십 읽기·쓰기
// ─────────────────────────────────────────────────────────────

/**
 * 멤버십 읽기. ok=false 면 DB 가 없거나 표·열이 없는 것(teambibl_membership.sql 미실행) → 결제를 받지 않는다
 * (돈만 빠져나가고 멤버십이 저장되지 않는 일을 막는다). ok=true 이고 row=null 이면 아직 멤버십이 없는 회원.
 */
export async function loadMembership(userId: string): Promise<{ ok: boolean; row: MembershipRow | null }> {
  const db = getSupabase();
  if (!db) return { ok: false, row: null };
  const { data, error } = await db
    .from("teambibl_memberships")
    .select(`${MEMBERSHIP_COLUMNS},updated_at`)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("[teambibl] 멤버십 표 읽기 실패:", error.code, error.message);
    return { ok: false, row: null };
  }
  return { ok: true, row: (data as MembershipRow | null) ?? null };
}

export async function getMembership(userId: string): Promise<MembershipRow | null> {
  return (await loadMembership(userId)).row;
}

/** 이 주문번호로 이미 성공한 결제가 있는지(새로 고침·두 번 누름으로 두 번 저장하지 않게) */
export async function hasSuccessfulPayment(orderId: string): Promise<boolean> {
  const db = getSupabase();
  if (!db) return false;
  const { data } = await db.from("payments").select("id").eq("order_id", orderId).eq("status", "success").limit(1);
  return !!data && data.length > 0;
}

/** 결제는 됐는데 멤버십에 반영되지 않은 결제를 찾는 기간(일) */
const UNLINKED_LOOKBACK_DAYS = 40;

export type CheckoutBlock = "active" | "canceled" | "pending";

/**
 * 결제 화면·카드 등록 화면·첫 결제 API 가 같이 쓰는 '지금 새로 결제해도 되는지'.
 *   active·canceled  checkoutBlocked 와 같다(자동 결제 중 · 해지했지만 기간이 남음)
 *   pending          최근 팀비블 결제가 성공했는데 멤버십 행이 그 뒤로 바뀌지 않았다(첫 결제 뒤 저장 실패·처리 중).
 *                    돈은 이미 빠져나갔으니 다시 청구하지 않고 비블이 확인할 때까지 기다리게 한다.
 * ok=false 면 표를 못 읽은 것(SQL 미실행 등) → 결제를 받지 않는다.
 */
export async function loadCheckoutState(
  userId: string,
): Promise<{ ok: boolean; row: MembershipRow | null; blocked: CheckoutBlock | null }> {
  const state = await loadMembership(userId);
  if (!state.ok) return { ok: false, row: null, blocked: null };
  const row = state.row;
  const base = checkoutBlocked(row);
  if (base) return { ok: true, row, blocked: base };

  const db = getSupabase();
  if (!db) return { ok: false, row, blocked: null };
  const since = new Date(Date.now() - UNLINKED_LOOKBACK_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await db
    .from("payments")
    .select("paid_at")
    .eq("user_id", userId)
    .eq("plan", TEAMBIBL_PLAN)
    .eq("status", "success")
    .gte("paid_at", since)
    .order("paid_at", { ascending: false })
    .limit(1);
  if (error) {
    console.error("[teambibl] 결제 기록 읽기 실패:", error.code, error.message);
    return { ok: false, row, blocked: null };
  }
  const lastPaid = data?.[0]?.paid_at ? new Date(data[0].paid_at as string).getTime() : NaN;
  if (Number.isFinite(lastPaid)) {
    const rowTouched = row?.updated_at ? new Date(row.updated_at).getTime() : NaN;
    // 행이 없거나, 마지막 결제 뒤로 한 번도 바뀌지 않았다(정상이면 결제 뒤 active 로 저장되거나 해지·만료로 바뀐다)
    if (!row || !Number.isFinite(rowTouched) || rowTouched < lastPaid) return { ok: true, row, blocked: "pending" };
  }
  return { ok: true, row, blocked: null };
}

// ─────────────────────────────────────────────────────────────
// 첫 결제 잠금(같은 회원이 두 탭·두 번 등록으로 동시에 들어와 두 번 청구되지 않게)
// ─────────────────────────────────────────────────────────────

type LockRedis = {
  set: (key: string, value: string, opts: { nx: true; ex: number }) => Promise<unknown>;
  get: <T>(key: string) => Promise<T | null>;
  del: (key: string) => Promise<unknown>;
};
let lockRedis: LockRedis | null | undefined;

async function getLockRedis(): Promise<LockRedis | null> {
  if (lockRedis !== undefined) return lockRedis;
  if (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    lockRedis = null;
    return null;
  }
  const { Redis } = await import("@upstash/redis");
  lockRedis = new Redis({ url: process.env.UPSTASH_REDIS_REST_URL, token: process.env.UPSTASH_REDIS_REST_TOKEN }) as unknown as LockRedis;
  return lockRedis;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

/**
 * 회원별 첫 결제 잠금(90초). 이미 다른 요청이 결제 중이면 { busy: true } 로 돌려주고 fn 을 부르지 않는다.
 * Redis 가 없거나 응답이 없으면 잠금 없이 진행한다(결제 자체를 막지 않는다. 그때도 loadCheckoutState 로 순서대로 오는 중복은 막힌다).
 */
export async function withCheckoutLock<T>(userId: string, fn: () => Promise<T>): Promise<{ busy: true } | { busy: false; value: T }> {
  const key = `teambibl:checkout:${userId}`;
  const token = randomUUID();
  let r: LockRedis | null = null;
  try {
    r = await getLockRedis();
    if (r) {
      const got = await withTimeout(r.set(key, token, { nx: true, ex: 90 }), 2000);
      if (got !== "OK") return { busy: true };
    }
  } catch (e) {
    console.warn("[teambibl] 결제 잠금을 쓰지 못해 잠금 없이 진행:", String(e));
    r = null;
  }
  try {
    return { busy: false, value: await fn() };
  } finally {
    if (r) {
      try {
        if ((await withTimeout(r.get<string>(key), 2000)) === token) await withTimeout(r.del(key), 2000);
      } catch {
        // 90초 뒤 저절로 풀린다
      }
    }
  }
}

/** 포트원 첫 결제 ID: 같은 카드 등록(빌링키)으로 두 번 들어와도 같은 ID 라 포트원이 두 번 청구하지 않는다 */
export function portoneFirstPaymentId(userId: string, billingKey: string): string {
  const h = createHash("sha256").update(billingKey).digest("hex").slice(0, 13);
  return `${TEAMBIBL_PORTONE_ORDER_PREFIX}${userId}_${h}`;
}

/** 완료 화면: 이 회원의 마지막 팀비블 성공 결제(금액·영수증 주소). 없으면 null */
export async function latestTeambiblPayment(userId: string): Promise<{ amount: number; paidAt: string; receiptUrl: string | null } | null> {
  const db = getSupabase();
  if (!db) return null;
  const { data } = await db
    .from("payments")
    .select("amount,paid_at,raw")
    .eq("user_id", userId)
    .eq("plan", TEAMBIBL_PLAN)
    .eq("status", "success")
    .order("paid_at", { ascending: false })
    .limit(1);
  const p = data?.[0];
  if (!p) return null;
  const raw = (p.raw && typeof p.raw === "object" ? p.raw : {}) as Raw;
  const receipt = raw.receipt && typeof raw.receipt === "object" ? (raw.receipt as Raw).url : undefined;
  const receiptUrl = typeof receipt === "string" && /^https:\/\/[^\s"'<>]+$/.test(receipt) ? receipt : null;
  return { amount: Number(p.amount), paidAt: String(p.paid_at), receiptUrl };
}

/**
 * 첫 결제 성공 뒤 멤버십을 active 로. 이번 기간 = 결제 시각부터 한 달.
 * 돈은 이미 빠져나갔으니 세 번까지 다시 시도하고, 그래도 안 되면 소유자에게 메일. 저장되면 true.
 */
export async function activateAfterFirstCharge(p: {
  userId: string;
  provider: MembershipProvider;
  billingKey: string;
  customerKey: string | null;
  amount: number;
  paidAt: Date;
  orderId: string;
}): Promise<boolean> {
  const db = getSupabase();
  if (!db) return false;
  const { periodEnd, nextBillingAt } = firstPeriod(p.paidAt);
  const now = p.paidAt.toISOString();
  const row = {
    user_id: p.userId,
    status: "active" as MembershipStatus,
    amount: p.amount,
    billing_key: p.billingKey,
    provider: p.provider,
    customer_key: p.customerKey,
    started_at: now,
    current_period_end: periodEnd.toISOString(),
    next_billing_at: nextBillingAt.toISOString(),
    canceled_at: null,
    fail_count: 0,
    // 결제 기록(payments.paid_at)보다 뒤여야 loadCheckoutState 가 '저장 안 됨'으로 보지 않는다
    updated_at: new Date().toISOString(),
  };
  let lastError: { code?: string; message?: string } | null = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const { error } = await db.from("teambibl_memberships").upsert(row, { onConflict: "user_id" });
    if (!error) return true;
    lastError = error;
    await new Promise((r) => setTimeout(r, 400 * attempt));
  }
  await sendBillingAlert("팀비블 첫 결제는 됐는데 멤버십이 저장되지 않았습니다", [
    `회원 ID: ${p.userId}`,
    `결제: ${p.provider} · ${won(p.amount)} · 주문번호 ${p.orderId}`,
    `오류: ${lastError?.code ?? ""} ${lastError?.message ?? ""}`,
    "",
    "이 회원은 VOD 가 열리지 않고 다음 달 자동 결제도 되지 않습니다.",
    "supabase/migrations/teambibl_membership.sql 을 실행했는지 확인한 뒤, 관리자 화면에서 확인하거나 환불해 주세요.",
  ]);
  return false;
}

/** 해지(회원·관리자 공용). 다음 결제 없음, 이번 기간 끝까지 VOD 유지 */
export async function cancelMembership(userId: string): Promise<{ ok: true; activeUntil: string | null } | { ok: false; error: string }> {
  const db = getSupabase();
  if (!db) return { ok: false, error: "DB 가 연결되지 않았습니다" };
  const m = await getMembership(userId);
  if (!m) return { ok: false, error: "멤버십이 없습니다" };
  if (m.status === "canceled") return { ok: true, activeUntil: m.current_period_end };
  if (m.status !== "active" && m.status !== "past_due") return { ok: false, error: "이미 끝난 멤버십입니다" };
  const now = new Date().toISOString();
  const { error } = await db
    .from("teambibl_memberships")
    .update({ status: "canceled", canceled_at: now, updated_at: now })
    .eq("user_id", userId)
    .in("status", ["active", "past_due"]);
  if (error) return { ok: false, error: "해지를 저장하지 못했습니다" };
  // past_due 에서 해지하면 이미 기간이 끝난 상태라 바로 닫힌다
  const until = m.current_period_end && new Date(m.current_period_end).getTime() > Date.now() ? m.current_period_end : null;
  return { ok: true, activeUntil: until };
}

/** 해지 취소(회원·관리자 공용). 이번 기간이 남아 있고 카드가 등록돼 있을 때만, 기간 끝나는 날 다시 자동 결제 */
export async function resumeMembership(userId: string): Promise<{ ok: true; nextBillingAt: string } | { ok: false; error: string }> {
  const db = getSupabase();
  if (!db) return { ok: false, error: "DB 가 연결되지 않았습니다" };
  const m = await getMembership(userId);
  if (!m) return { ok: false, error: "멤버십이 없습니다" };
  if (m.status !== "canceled") return { ok: false, error: "해지한 멤버십만 다시 이어 갈 수 있습니다" };
  if (!m.current_period_end || new Date(m.current_period_end).getTime() <= Date.now()) {
    return { ok: false, error: "이용 기간이 끝나 다시 결제해야 합니다" };
  }
  if (!m.billing_key) return { ok: false, error: "등록된 카드가 없어 다시 결제해야 합니다" };
  const nextBillingAt = kstDayStart(m.current_period_end).toISOString();
  const now = new Date().toISOString();
  const { error } = await db
    .from("teambibl_memberships")
    .update({ status: "active", canceled_at: null, next_billing_at: nextBillingAt, fail_count: 0, updated_at: now })
    .eq("user_id", userId)
    .eq("status", "canceled");
  if (error) return { ok: false, error: "저장하지 못했습니다" };
  return { ok: true, nextBillingAt };
}

/**
 * 관리자 기간 변경. 자동 결제 중(active·past_due, 카드 있음)이면 새 끝나는 날 0시에 청구하고,
 * 해지·만료 상태면 결제 없이 그날까지 VOD 를 연다(status canceled).
 */
export async function extendMembership(userId: string, newEnd: Date): Promise<{ ok: true; status: MembershipStatus } | { ok: false; error: string }> {
  const db = getSupabase();
  if (!db) return { ok: false, error: "DB 가 연결되지 않았습니다" };
  if (!(newEnd.getTime() > Date.now())) return { ok: false, error: "끝나는 날은 오늘 이후여야 합니다" };
  const m = await getMembership(userId);
  if (!m) return { ok: false, error: "멤버십이 없습니다" };
  const now = new Date().toISOString();
  const billing = (m.status === "active" || m.status === "past_due") && !!m.billing_key;
  const patch = billing
    ? { status: "active", current_period_end: newEnd.toISOString(), next_billing_at: kstDayStart(newEnd).toISOString(), fail_count: 0, updated_at: now }
    : { status: "canceled", current_period_end: newEnd.toISOString(), canceled_at: m.canceled_at ?? now, updated_at: now };
  const { error } = await db.from("teambibl_memberships").update(patch).eq("user_id", userId);
  if (error) return { ok: false, error: "저장하지 못했습니다" };
  return { ok: true, status: patch.status as MembershipStatus };
}

/**
 * 관리자 환불: 팀비블 결제 한 건을 PG 에서 취소(전액 또는 일부)하고 멤버십을 바로 끝낸다(expired, 카드 키 지움).
 * 사이트 요금제(subscriptions · profiles.plan)는 그대로 둔다.
 */
export async function refundTeambiblPayment(p: {
  userId: string;
  paymentRowId: string;
  amount?: number;
  reason: string;
}): Promise<{ ok: true; refunded: number } | { ok: false; status: number; error: string }> {
  const db = getSupabase();
  if (!db) return { ok: false, status: 500, error: "DB 가 연결되지 않았습니다" };
  const { data: pay, error } = await db
    .from("payments")
    .select("id,user_id,plan,amount,order_id,payment_key,status,raw")
    .eq("id", p.paymentRowId)
    .maybeSingle();
  if (error || !pay) return { ok: false, status: 404, error: "결제 기록을 찾지 못했습니다" };
  if (pay.user_id !== p.userId || pay.plan !== TEAMBIBL_PLAN) return { ok: false, status: 400, error: "이 회원의 팀비블 결제가 아닙니다" };
  if (pay.status !== "success") return { ok: false, status: 409, error: "이미 취소됐거나 실패한 결제입니다" };

  const paid = Number(pay.amount);
  const amount = p.amount === undefined ? paid : p.amount;
  if (!Number.isInteger(amount) || amount < 1 || amount > paid) {
    return { ok: false, status: 400, error: `환불 금액은 1원부터 ${won(paid)}까지입니다` };
  }

  const isPortone = String(pay.order_id).startsWith(TEAMBIBL_PORTONE_ORDER_PREFIX);
  if (!isPortone && !pay.payment_key) return { ok: false, status: 400, error: "토스 결제 키가 없어 취소할 수 없습니다" };
  const res = isPortone
    ? await cancelPortone(String(pay.order_id), p.reason, amount)
    : await cancelToss(String(pay.payment_key), p.reason, amount);
  if (!res.ok) return { ok: false, status: 502, error: `${isPortone ? "포트원" : "토스"} 취소 실패: ${res.message}` };

  const now = new Date().toISOString();
  const raw = (pay.raw && typeof pay.raw === "object" ? pay.raw : {}) as Raw;
  const [payUpd, memUpd] = await Promise.all([
    db
      .from("payments")
      .update({ status: "cancelled", raw: { ...raw, teambibl_refund: { amount, reason: p.reason, at: now, response: res.raw } } })
      .eq("id", pay.id),
    db
      .from("teambibl_memberships")
      .update({ status: "expired", current_period_end: now, next_billing_at: null, billing_key: null, updated_at: now })
      .eq("user_id", p.userId),
  ]);
  if (payUpd.error || memUpd.error) {
    await sendBillingAlert("팀비블 환불은 됐는데 기록을 저장하지 못했습니다", [
      `회원 ID: ${p.userId}`,
      `환불: ${won(amount)} / 결제 ${won(paid)} · 주문번호 ${pay.order_id}`,
      payUpd.error ? `결제 기록 오류: ${payUpd.error.code ?? ""} ${payUpd.error.message}` : "결제 기록 저장됨",
      memUpd.error ? `멤버십 오류: ${memUpd.error.code ?? ""} ${memUpd.error.message}` : "멤버십 종료 저장됨",
      "",
      "멤버십이 끝나지 않았다면 다음 달에 다시 청구될 수 있습니다. 관리자 화면에서 해지해 주세요.",
    ]);
  }
  return { ok: true, refunded: amount };
}

// ─────────────────────────────────────────────────────────────
// 관리자 목록
// ─────────────────────────────────────────────────────────────

export interface AdminMembershipPayment {
  id: string;
  amount: number;
  status: string;
  paidAt: string;
  provider: MembershipProvider;
}

export interface AdminMembership {
  userId: string;
  email: string | null;
  status: MembershipStatus;
  provider: MembershipProvider | null;
  amount: number;
  hasCard: boolean;
  startedAt: string;
  currentPeriodEnd: string | null;
  nextBillingAt: string | null;
  canceledAt: string | null;
  failCount: number;
  payments: AdminMembershipPayment[];
}

/** 관리자 화면: 멤버십 전체와 회원별 팀비블 결제(최근 6건). 표가 없으면 null */
export async function listMembershipsForAdmin(): Promise<AdminMembership[] | null> {
  const db = getSupabase();
  if (!db) return null;
  const { data, error } = await db
    .from("teambibl_memberships")
    .select(MEMBERSHIP_COLUMNS)
    .order("started_at", { ascending: false })
    .limit(500);
  if (error || !data) return null;
  const rows = data as MembershipRow[];
  const ids = rows.map((r) => r.user_id);
  const emails = new Map<string, string>();
  const pays = new Map<string, AdminMembershipPayment[]>();
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const [{ data: profiles }, { data: payments }] = await Promise.all([
      db.from("profiles").select("id, email").in("id", chunk),
      db
        .from("payments")
        .select("id,user_id,amount,status,paid_at,order_id")
        .eq("plan", TEAMBIBL_PLAN)
        .in("user_id", chunk)
        .in("status", ["success", "cancelled"])
        .order("paid_at", { ascending: false })
        .limit(2000),
    ]);
    for (const p of profiles ?? []) if (p.email) emails.set(p.id, p.email);
    for (const p of payments ?? []) {
      const list = pays.get(p.user_id) ?? [];
      if (list.length < 6) {
        list.push({
          id: p.id,
          amount: Number(p.amount),
          status: p.status,
          paidAt: p.paid_at,
          provider: String(p.order_id).startsWith(TEAMBIBL_PORTONE_ORDER_PREFIX) ? "portone" : "toss",
        });
      }
      pays.set(p.user_id, list);
    }
  }
  return rows.map((r) => ({
    userId: r.user_id,
    email: emails.get(r.user_id) ?? null,
    status: r.status,
    provider: r.provider,
    amount: chargeAmountOf(r),
    hasCard: !!r.billing_key,
    startedAt: r.started_at,
    currentPeriodEnd: r.current_period_end,
    nextBillingAt: r.next_billing_at,
    canceledAt: r.canceled_at,
    failCount: r.fail_count ?? 0,
    payments: pays.get(r.user_id) ?? [],
  }));
}

// ─────────────────────────────────────────────────────────────
// 매달 결제(결제 크론 /api/cron/billing 이 부른다)
// ─────────────────────────────────────────────────────────────

export interface TeambiblCronResult {
  userId: string;
  status: "success" | "failed" | "expired" | "skipped";
  pg?: MembershipProvider;
  reason?: string;
}

export interface TeambiblCronSummary {
  ended: number;
  results: TeambiblCronResult[];
  /** 소유자 메일에 넣을 줄(알릴 일이 없으면 빈 배열) */
  mailLines: string[];
}

async function renewOne(db: Db, m: MembershipRow, now: Date, email: string, name: string): Promise<TeambiblCronResult> {
  const provider: MembershipProvider = m.provider === "portone" ? "portone" : "toss";
  const amount = chargeAmountOf(m);
  const ymd = kstYmd(now);
  const orderId =
    provider === "portone" ? `${TEAMBIBL_PORTONE_ORDER_PREFIX}r_${m.user_id}_${ymd}` : `teambibl_r_${m.user_id}_${ymd}`;
  const nowIso = now.toISOString();

  // 이미 오늘 청구가 됐는데(크론 두 번 실행 등) 기간 저장만 빠진 경우: 다시 청구하지 않고 기간만 늘린다
  let charge: ChargeResult;
  if (await hasSuccessfulPayment(orderId)) {
    charge = { ok: true, paymentKey: "", raw: { note: "already charged" } };
  } else if (!m.billing_key) {
    charge = { ok: false, message: "등록된 카드 키 없음", raw: {} };
  } else if (provider === "portone") {
    charge = await chargePortone({ billingKey: m.billing_key, paymentId: orderId, amount, customer: { id: m.user_id, name, email } });
  } else {
    charge = await chargeToss({
      billingKey: m.billing_key,
      customerKey: m.customer_key || m.user_id,
      amount,
      orderId,
      customerEmail: email,
      customerName: name,
    });
  }

  if (charge.ok) {
    const { periodEnd, nextBillingAt } = renewedPeriod(m.current_period_end, now, m.started_at);
    const { error } = await db
      .from("teambibl_memberships")
      .update({
        status: "active",
        current_period_end: periodEnd.toISOString(),
        next_billing_at: nextBillingAt.toISOString(),
        fail_count: 0,
        updated_at: nowIso,
      })
      .eq("user_id", m.user_id);
    if (error) {
      await sendBillingAlert("팀비블 갱신 결제 뒤 기간 저장 실패 (중복 청구 위험)", [
        `회원 ${email || m.user_id} (${m.user_id})`,
        `${provider} · ${won(amount)} · 주문번호 ${orderId}`,
        `오류: ${error.code ?? ""} ${error.message}`,
        "같은 날 다시 돌면 주문번호가 같아 청구되지 않지만, 내일 크론 전에 관리자 화면에서 끝나는 날을 맞춰 주세요.",
      ]);
    }
    if (charge.paymentKey) {
      await insertPayment({ userId: m.user_id, plan: TEAMBIBL_PLAN, amount, orderId, paymentKey: charge.paymentKey, status: "success", raw: charge.raw });
    }
    return { userId: m.user_id, status: "success", pg: provider };
  }

  await insertPayment({ userId: m.user_id, plan: TEAMBIBL_PLAN, amount, orderId, status: "failed", raw: charge.raw });
  const giveUp = overdueDays(m.next_billing_at, now.getTime()) >= TEAMBIBL_GRACE_DAYS;
  const { error } = await db
    .from("teambibl_memberships")
    .update({ status: giveUp ? "expired" : "past_due", fail_count: (m.fail_count ?? 0) + 1, updated_at: nowIso })
    .eq("user_id", m.user_id);
  const reason = `${charge.uncertain ? "응답 없음(청구 여부 확인 필요) " : ""}${charge.message}${error ? ` · 상태 저장 실패 ${error.message}` : ""}`;
  return { userId: m.user_id, status: giveUp ? "expired" : "failed", pg: provider, reason };
}

/**
 * 1. 해지했고 이번 기간이 끝난 멤버 → expired
 * 2. 결제일이 지난 active·past_due 멤버 → 청구. 성공하면 기간 +1달, 실패하면 past_due(결제일부터 3일 동안 매일 다시) → 그 뒤 expired
 * 3. 점검: 최근 3일 팀비블 성공 결제인데 멤버십 행이 없는 회원
 * 사이트 요금제 크론과 따로 돈다(서로 표를 건드리지 않는다).
 */
export async function runTeambiblBilling(db: Db, now: Date = new Date()): Promise<TeambiblCronSummary> {
  const nowIso = now.toISOString();
  const problems: string[] = [];

  // 표가 아직 없으면(SQL 실행 전, 팀비블 결제를 열기 전) 조용히 건너뛴다. 열이 빠진 반쯤 된 상태는 아래에서 메일로 알린다
  const probe = await db.from("teambibl_memberships").select("user_id").limit(1);
  if (probe.error && (probe.error.code === "42P01" || probe.error.code === "PGRST205")) {
    console.warn("[cron/billing] teambibl_memberships 표 없음, 팀비블 결제 건너뜀");
    return { ended: 0, results: [], mailLines: [] };
  }

  // 1
  const { data: ended, error: endErr } = await db
    .from("teambibl_memberships")
    .update({ status: "expired", updated_at: nowIso })
    .eq("status", "canceled")
    .lte("current_period_end", nowIso)
    .select("user_id");
  if (endErr) problems.push(`해지 멤버 기간 끝 처리 실패: ${endErr.code ?? ""} ${endErr.message}`);

  // 2
  const { data: due, error: dueErr } = await db
    .from("teambibl_memberships")
    .select(MEMBERSHIP_COLUMNS)
    .in("status", ["active", "past_due"])
    .lte("next_billing_at", nowIso);
  if (dueErr) problems.push(`멤버십 조회 실패(표·열이 없을 수 있음): ${dueErr.code ?? ""} ${dueErr.message}`);

  const dueRows = (due ?? []) as MembershipRow[];
  const profiles = new Map<string, { email: string; name: string }>();
  if (dueRows.length) {
    const { data: ps } = await db.from("profiles").select("id, email, first_name").in("id", dueRows.map((m) => m.user_id));
    for (const p of ps ?? []) profiles.set(p.id, { email: p.email ?? "", name: p.first_name || "고객" });
  }

  const results: TeambiblCronResult[] = [];
  for (const m of dueRows) {
    const prof = profiles.get(m.user_id) ?? { email: "", name: "고객" };
    try {
      results.push(await renewOne(db, m, now, prof.email, prof.name));
    } catch (e) {
      results.push({ userId: m.user_id, status: "failed", pg: m.provider ?? undefined, reason: `예외 ${String(e)}` });
    }
  }

  // 3
  try {
    const since = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const { data: pays } = await db
      .from("payments")
      .select("user_id,amount,paid_at")
      .eq("plan", TEAMBIBL_PLAN)
      .eq("status", "success")
      .gte("paid_at", since);
    const payers = [...new Map((pays ?? []).map((p) => [p.user_id as string, p])).values()];
    if (payers.length) {
      const { data: rows } = await db.from("teambibl_memberships").select("user_id").in("user_id", payers.map((p) => p.user_id));
      const have = new Set((rows ?? []).map((r) => r.user_id as string));
      for (const p of payers) {
        if (!have.has(p.user_id)) {
          problems.push(`팀비블 결제했는데 멤버십 행이 없음: 회원 ${p.user_id} · ${won(Number(p.amount))} · ${String(p.paid_at).slice(0, 10)}`);
        }
      }
    }
  } catch (e) {
    problems.push(`팀비블 점검 실패: ${String(e)}`);
  }

  const failed = results.filter((r) => r.status === "failed");
  const gaveUp = results.filter((r) => r.status === "expired");
  const mailLines: string[] = [];
  if (problems.length || failed.length || gaveUp.length) {
    const who = (id: string) => {
      const e = profiles.get(id)?.email;
      return e ? `${e} (${id})` : id;
    };
    mailLines.push("■ 팀비블 멤버십");
    for (const p of problems) mailLines.push(p);
    if (failed.length) {
      mailLines.push(`갱신 결제 실패 ${failed.length}건 (결제일부터 ${TEAMBIBL_GRACE_DAYS}일 동안 매일 다시 시도, 그동안 VOD 는 열어 둠)`);
      for (const f of failed) mailLines.push(`회원 ${who(f.userId)} · ${f.pg ?? ""} · ${f.reason ?? ""}`);
    }
    if (gaveUp.length) {
      mailLines.push(`${TEAMBIBL_GRACE_DAYS}일 동안 결제가 안 돼 멤버십을 끝낸 회원 ${gaveUp.length}명 (VOD 닫힘)`);
      for (const f of gaveUp) mailLines.push(`회원 ${who(f.userId)} · ${f.pg ?? ""} · ${f.reason ?? ""}`);
    }
    mailLines.push(`성공 ${results.filter((r) => r.status === "success").length}건 · 해지 뒤 기간 끝 ${ended?.length ?? 0}건`);
    mailLines.push("");
  }

  return { ended: ended?.length ?? 0, results, mailLines };
}
