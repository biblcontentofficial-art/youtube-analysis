/**
 * 검색 횟수 제한 관리
 * - 로그인: Clerk userId + Redis/Memory
 * - 비로그인: 쿠키 기반 (브라우저별 추적)
 *
 * 플랜별 추적 방식:
 * - free: 일별 (search:d:{userId}:{YYYY-MM-DD})
 * - starter: 월별 + 일별 (search:m:{userId}:{YYYY-MM} + search:d:{userId}:{YYYY-MM-DD})
 * - pro: 월별 (search:m:{userId}:{YYYY-MM})
 * - team(팀비블): 하루 한도만(일별 키로 제한, 월별 키는 관리자 통계용으로 세기만 함)
 * - business/admin: 월별 (무제한, 통계용)
 * 요금제는 auth.ts getPlanAccess 가 정한다. 팀비블 멤버십(월 정기결제)이 유효하면 business 로 본다.
 */

import { auth, currentUser } from "@/lib/auth";
import { cookies } from "next/headers";
import { PLANS, PlanKey } from "./stripe";

const COOKIE_NAME = "bibl_search_count";
const COOKIE_DATE = "bibl_search_date";

let redis: import("@upstash/redis").Redis | null = null;

async function getRedis() {
  if (redis) return redis;
  if (
    process.env.UPSTASH_REDIS_REST_URL &&
    process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    const { Redis } = await import("@upstash/redis");
    redis = new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    });
  }
  return redis;
}

const memoryStore = new Map<string, number>();

function dailyKey(userId: string) {
  return `search:d:${userId}:${new Date().toISOString().slice(0, 10)}`;
}

function monthlyKey(userId: string) {
  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  return `search:m:${userId}:${ym}`;
}

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

function pruneMemoryStore() {
  const today = todayString();
  const now = new Date();
  const currentYM = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  for (const key of memoryStore.keys()) {
    // 일별 키: 오늘이 아니면 삭제
    if (key.startsWith("search:d:") && !key.endsWith(`:${today}`)) {
      memoryStore.delete(key);
    }
    // 월별 키: 이번 달이 아니면 삭제
    if (key.startsWith("search:m:") && !key.includes(`:${currentYM}`)) {
      memoryStore.delete(key);
    }
  }
}

/**
 * Redis Lua 스크립트로 원자적 체크 + 증가
 * current >= limit → 증가하지 않고 { ok: false, used: current } 반환
 * current <  limit → 증가하고  { ok: true,  used: newval  } 반환
 * TTL이 없으면(키 신규) ttlSeconds 설정
 */
async function atomicIncrIfUnder(
  key: string,
  limit: number,
  ttlSeconds: number,
  r: NonNullable<typeof redis>
): Promise<{ ok: boolean; used: number }> {
  const script = `
local cur = tonumber(redis.call('GET', KEYS[1])) or 0
if cur >= tonumber(ARGV[1]) then return {0, cur} end
local nv = redis.call('INCR', KEYS[1])
if redis.call('TTL', KEYS[1]) == -1 then
  redis.call('EXPIRE', KEYS[1], tonumber(ARGV[2]))
end
return {1, nv}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const res = await r.eval(script, [key], [String(limit), String(ttlSeconds)]) as any;
  return { ok: Number(res[0]) === 1, used: Number(res[1]) };
}

async function getCount(key: string, r: typeof redis): Promise<number> {
  if (r) {
    try {
      return (await r.get<number>(key)) ?? 0;
    } catch {
      return memoryStore.get(key) ?? 0;
    }
  }
  return memoryStore.get(key) ?? 0;
}

async function incrWithTtl(key: string, ttlSeconds: number, r: typeof redis): Promise<number> {
  if (r) {
    try {
      const val = await r.incr(key);
      if (val === 1) await r.expire(key, ttlSeconds);
      return val;
    } catch {
      pruneMemoryStore();
      const val = (memoryStore.get(key) ?? 0) + 1;
      memoryStore.set(key, val);
      return val;
    }
  }
  pruneMemoryStore();
  const val = (memoryStore.get(key) ?? 0) + 1;
  memoryStore.set(key, val);
  return val;
}

function secondsUntilMidnight(): number {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setUTCDate(midnight.getUTCDate() + 1);
  midnight.setUTCHours(0, 0, 0, 0);
  return Math.max(Math.floor((midnight.getTime() - now.getTime()) / 1000), 1);
}

function secondsUntilNextMonth(): number {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return Math.max(Math.floor((next.getTime() - now.getTime()) / 1000), 1);
}

/** 로그인 사용자의 기능 요금제(auth.ts getPlanAccess: 팀비블 멤버면 가장 높은 유료 요금제)와 팀비블 여부 */
async function getPlanState(): Promise<{ plan: PlanKey; teambibl: boolean }> {
  try {
    const user = await currentUser();
    const plan = (user?.plan as PlanKey) ?? "free";
    return { plan: plan in PLANS ? plan : "free", teambibl: !!user?.teambibl };
  } catch {
    return { plan: "free", teambibl: false };
  }
}

export async function getUserPlan(): Promise<PlanKey> {
  return (await getPlanState()).plan;
}

async function getServerUserId(): Promise<string | null> {
  try {
    const { userId } = await auth();
    return userId;
  } catch {
    return null;
  }
}

function getCookieCount(): number {
  try {
    const jar = cookies();
    const date = jar.get(COOKIE_DATE)?.value;
    const count = jar.get(COOKIE_NAME)?.value;
    if (date !== todayString()) return 0;
    return parseInt(count || "0");
  } catch {
    return 0;
  }
}

export type UsageResult = {
  used: number;
  limit: number;
  /** 기능 요금제(팀비블 멤버면 가장 높은 유료 요금제) */
  plan: PlanKey;
  isMonthly: boolean;
  unlimited: boolean;
  /** 팀비블 멤버십으로 이용 중인지(요금제 화면이 업그레이드를 권하지 않게) */
  teambibl: boolean;
};

export async function getSearchUsage(): Promise<UsageResult> {
  const userId = await getServerUserId();

  if (!userId) {
    const used = getCookieCount();
    return { used, limit: PLANS.free.dailySearchLimit!, plan: "free", isMonthly: false, unlimited: false, teambibl: false };
  }

  const { plan, teambibl } = await getPlanState();
  const planData = PLANS[plan];
  const r = await getRedis();

  // Free: 일별 추적 + 추천 보너스
  if (plan === "free") {
    const key = dailyKey(userId);
    const used = await getCount(key, r);
    let bonus = 0;
    if (r) {
      try { bonus = await r.get<number>(`ref:bonus:${userId}`) ?? 0; } catch {}
    }
    return { used, limit: planData.dailySearchLimit! + bonus, plan, isMonthly: false, unlimited: false, teambibl };
  }

  // 팀비블: 하루 한도만(월 한도 없음)
  if (planData.monthlySearchLimit === null && planData.dailySearchLimit !== null) {
    const used = await getCount(dailyKey(userId), r);
    return { used, limit: planData.dailySearchLimit, plan, isMonthly: false, unlimited: false, teambibl };
  }

  // Business/Admin: 무제한 (통계용 월별 카운트)
  if (planData.monthlySearchLimit === null && planData.dailySearchLimit === null) {
    const key = monthlyKey(userId);
    const used = await getCount(key, r);
    return { used, limit: 9999, plan, isMonthly: true, unlimited: true, teambibl };
  }

  // Starter/Pro: 월별 추적 (+ Starter는 일별도 체크)
  const mKey = monthlyKey(userId);
  const used = await getCount(mKey, r);
  return { used, limit: planData.monthlySearchLimit!, plan, isMonthly: true, unlimited: false, teambibl };
}

// 글로벌 일별 검색 카운터 키 (모든 플랜 합산 — YouTube API 사용량 추적용)
function globalDailyKey() {
  return `search:global:d:${todayString()}`;
}

async function _incrementSearchCountCore(): Promise<{ ok: boolean; used: number; limit: number }> {
  const userId = await getServerUserId();

  if (!userId) {
    // 비로그인: 쿠키 기반 Free 한도
    const limit = PLANS.free.dailySearchLimit!;
    const current = getCookieCount();
    if (current >= limit) return { ok: false, used: current, limit };

    const newCount = current + 1;
    try {
      const jar = cookies();
      jar.set(COOKIE_NAME, String(newCount), { path: "/", maxAge: 86400 });
      jar.set(COOKIE_DATE, todayString(), { path: "/", maxAge: 86400 });
    } catch {}
    return { ok: true, used: newCount, limit };
  }

  const plan = await getUserPlan();
  const planData = PLANS[plan];
  const r = await getRedis();

  // ── Free: 일별 제한 ──────────────────────────────────────────────────────
  if (plan === "free") {
    const key = dailyKey(userId);
    const limit = planData.dailySearchLimit!;

    if (r) {
      try {
        const result = await atomicIncrIfUnder(key, limit, secondsUntilMidnight(), r);
        return { ok: result.ok, used: result.used, limit };
      } catch { /* Lua 실패 → 메모리 폴백 */ }
    }

    // 메모리 폴백 (개발환경 / Redis 장애)
    pruneMemoryStore();
    const current = memoryStore.get(key) ?? 0;
    if (current >= limit) return { ok: false, used: current, limit };
    const used = current + 1;
    memoryStore.set(key, used);
    return { ok: true, used, limit };
  }

  // ── 팀비블: 하루 한도만(월 한도 없음). 월별 키는 관리자 통계용으로 세기만 한다 ──
  if (planData.monthlySearchLimit === null && planData.dailySearchLimit !== null) {
    const key = dailyKey(userId);
    const limit = planData.dailySearchLimit;
    let result: { ok: boolean; used: number } | null = null;
    if (r) {
      try { result = await atomicIncrIfUnder(key, limit, secondsUntilMidnight(), r); } catch { /* 폴백 */ }
    }
    if (!result) {
      const current = await getCount(key, r);
      if (current >= limit) result = { ok: false, used: current };
      else result = { ok: true, used: await incrWithTtl(key, secondsUntilMidnight(), r) };
    }
    if (result.ok) await incrWithTtl(monthlyKey(userId), secondsUntilNextMonth(), r);
    return { ok: result.ok, used: result.used, limit };
  }

  // ── Business/Admin: 무제한 (카운트만 기록) ───────────────────────────────
  if (planData.monthlySearchLimit === null && planData.dailySearchLimit === null) {
    const key = monthlyKey(userId);
    await incrWithTtl(key, secondsUntilNextMonth(), r);
    return { ok: true, used: 0, limit: 9999 };
  }

  // ── Starter/Pro: 원자적 처리 (Redis 사용 시) ─────────────────────────────
  if (r) {
    try {
      // Starter: 일별 상한 원자적 체크+증가 먼저
      if (planData.dailySearchLimit !== null) {
        const dKey = dailyKey(userId);
        const dailyResult = await atomicIncrIfUnder(
          dKey, planData.dailySearchLimit, secondsUntilMidnight(), r
        );
        if (!dailyResult.ok) {
          return { ok: false, used: dailyResult.used, limit: planData.dailySearchLimit };
        }
      }

      // 월별 상한 원자적 체크+증가
      const mKey = monthlyKey(userId);
      const monthlyLimit = planData.monthlySearchLimit!;
      const monthlyResult = await atomicIncrIfUnder(
        mKey, monthlyLimit, secondsUntilNextMonth(), r
      );
      // 월별 실패 시: 이미 증가된 일별 카운트는 그대로 둠 (허용 오차)
      return { ok: monthlyResult.ok, used: monthlyResult.used, limit: monthlyLimit };
    } catch { /* Lua 실패 → 폴백 */ }
  }

  // ── 폴백: 기존 비원자적 방식 (Redis 없음 or Lua 실패) ──────────────────
  if (planData.dailySearchLimit !== null) {
    const dKey = dailyKey(userId);
    const dailyUsed = await getCount(dKey, r);
    if (dailyUsed >= planData.dailySearchLimit) {
      return { ok: false, used: dailyUsed, limit: planData.dailySearchLimit };
    }
  }

  const mKey = monthlyKey(userId);
  const monthlyLimit = planData.monthlySearchLimit!;
  const monthlyUsed = await getCount(mKey, r);
  if (monthlyUsed >= monthlyLimit) {
    return { ok: false, used: monthlyUsed, limit: monthlyLimit };
  }

  const newMonthly = await incrWithTtl(mKey, secondsUntilNextMonth(), r);

  if (planData.dailySearchLimit !== null) {
    const dKey = dailyKey(userId);
    await incrWithTtl(dKey, secondsUntilMidnight(), r);
  }

  return { ok: newMonthly <= monthlyLimit, used: newMonthly, limit: monthlyLimit };
}

export async function incrementSearchCount(): Promise<{ ok: boolean; used: number; limit: number }> {
  const result = await _incrementSearchCountCore();
  if (result.ok) {
    // 성공한 검색만 글로벌 카운터에 합산 (fire-and-forget, YouTube API 사용량 추적용)
    void (async () => {
      try {
        const r = await getRedis();
        const gKey = globalDailyKey();
        if (r) {
          await r.incr(gKey);
          await r.expire(gKey, secondsUntilMidnight() + 86400); // 자정 후 24h 여유
        } else {
          memoryStore.set(gKey, (memoryStore.get(gKey) ?? 0) + 1);
        }
      } catch {}
    })();
  }
  return result;
}
