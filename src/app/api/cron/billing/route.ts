/**
 * 정기 자동 결제 Cron Job (매일 01:00 KST, vercel.json)
 * GET /api/cron/billing
 *
 * 0. 점검: subscriptions 에 코드가 쓰는 칼럼이 다 있는지 + 최근 성공 결제자 중 구독 행이 빠진 사람이 있는지
 *    → 문제가 있으면 소유자에게 메일. 2026-04~11 period 칼럼 누락으로 구독 저장이 7개월간 조용히 실패했던 사고 재발 방지.
 * 1. 해지(cancelled)했고 기간이 지난 구독 → 플랜 free, status expired
 * 2. 결제일이 지난 active 구독(카드 키 있음) → PG별(Toss / PortOne) 결제, 다음 결제일을 원래 결제일 기준 +1달/+12달
 *    결제 실패는 매일 다시 시도하고, 결제일부터 GRACE_DAYS 가 지나도 실패하면 플랜 free + expired.
 * 3. 실패·만료·점검 결과가 있으면 소유자에게 요약 메일.
 * 팀비블 멤버십(teambibl_memberships, 월 490,000원)은 따로 돈다(src/lib/teambiblBilling.ts runTeambiblBilling).
 *   사이트 요금제 구독·플랜은 건드리지 않고, 결과 줄만 같은 요약 메일에 붙는다.
 *
 * 카드 키가 없는 active 구독(2026-04~11 저장 사고 때 가입한 7명, 일회성 결제)은 건드리지 않는다.
 * 소유자 결정 2026-11-20: "이 사람들은 몇 명 안 되니까 쓰게 두고, 다음 결제자부터 제대로".
 *
 * PG 구분: billing_key가 "portone:" prefix이면 PortOne, 아니면 Toss
 */

import { NextRequest, NextResponse } from "next/server";
import { updateUserPlan } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { TOSS_PLANS, TossPlanKey } from "@/lib/toss";
import { PORTONE_PLANS, PORTONE_API_SECRET, PORTONE_BILLING_KEY_PREFIX, PortonePlanKey } from "@/lib/portone";
import { insertPayment, SUBSCRIPTION_COLUMNS } from "@/lib/db";
import { sendBillingAlert } from "@/lib/billingAlert";
import { verifyBearerToken } from "@/lib/authUtils";
import { TEAMBIBL_PLAN } from "@/lib/teambibl";
import { runTeambiblBilling, type TeambiblCronSummary } from "@/lib/teambiblBilling";

export const maxDuration = 60;

/** 갱신 결제가 실패해도 플랜을 유지하며 매일 다시 시도하는 기간 */
const GRACE_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

type Result = { userId: string; status: string; pg?: string; reason?: string };
type Db = NonNullable<ReturnType<typeof getSupabase>>;

/** 원래 결제일 기준으로 다음 결제일 계산(크론이 늦게 돌아도 결제일이 밀리지 않게). 지난 날짜면 미래가 될 때까지 넘긴다 */
function nextBillingFrom(prev: string | null, period: "monthly" | "yearly"): string {
  const now = Date.now();
  const d = prev ? new Date(prev) : new Date();
  do {
    if (period === "yearly") d.setFullYear(d.getFullYear() + 1);
    else d.setMonth(d.getMonth() + 1);
  } while (d.getTime() <= now);
  return d.toISOString();
}

/** 0. 점검: 칼럼 누락 · 구독 행 누락 */
async function healthCheck(db: Db): Promise<string[]> {
  const problems: string[] = [];

  const { error: colErr } = await db.from("subscriptions").select(SUBSCRIPTION_COLUMNS).limit(1);
  if (colErr) {
    problems.push(`subscriptions 표 조회 실패(칼럼 누락 가능): ${colErr.code ?? ""} ${colErr.message}`);
    problems.push("→ 이 상태면 새 결제자의 구독이 저장되지 않습니다. 바로 확인이 필요합니다.");
  }

  // 최근 3일 성공 결제 중 구독 행이 없는 회원(구독 저장이 실패한 것)
  // 팀비블 멤버십 결제는 subscriptions 가 아니라 teambibl_memberships 에 저장하므로 빼고 본다(runTeambiblBilling 이 따로 점검)
  const since = new Date(Date.now() - 3 * DAY_MS).toISOString();
  const { data: pays } = await db
    .from("payments")
    .select("user_id,plan,amount,paid_at")
    .eq("status", "success")
    .neq("plan", TEAMBIBL_PLAN)
    .gte("paid_at", since);
  const payers = [...new Map((pays ?? []).map((p) => [p.user_id as string, p])).values()];
  if (payers.length) {
    const { data: subs } = await db
      .from("subscriptions")
      .select("user_id")
      .in("user_id", payers.map((p) => p.user_id));
    const have = new Set((subs ?? []).map((s) => s.user_id as string));
    for (const p of payers) {
      if (!have.has(p.user_id)) {
        problems.push(
          `결제했는데 구독 행이 없음: 회원 ${p.user_id} · ${p.plan} · ${Number(p.amount).toLocaleString("ko-KR")}원 · ${String(p.paid_at).slice(0, 10)}`
        );
      }
    }
  }
  return problems;
}

async function expireSub(db: Db, userId: string, now: string) {
  await updateUserPlan(userId, "free");
  await db.from("subscriptions").update({ status: "expired", updated_at: now }).eq("user_id", userId);
}

export async function GET(req: NextRequest) {
  // Vercel Cron은 Authorization: Bearer <CRON_SECRET> 헤더를 전송 (timing-safe 비교)
  if (!verifyBearerToken(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getSupabase();
  if (!db) return NextResponse.json({ error: "DB not configured" }, { status: 500 });

  const now = new Date().toISOString();

  // ── 0. 점검 ────────────────────────────────────────────────────────
  const problems = await healthCheck(db).catch((e) => [`점검 자체가 실패: ${String(e)}`]);

  // ── 팀비블 멤버십(따로 도는 정기결제. 사이트 구독 조회가 실패해도 먼저 처리한다) ──
  const teambibl: TeambiblCronSummary = await runTeambiblBilling(db).catch((e) => ({
    ended: 0,
    results: [],
    mailLines: ["■ 팀비블 멤버십", `팀비블 정기결제 처리 자체가 실패: ${String(e)}`, ""],
  }));

  // ── 1. 해지됐고 기간이 지난 구독 → free 로 다운그레이드 ──────────────────
  const { data: expiredSubs } = await db
    .from("subscriptions")
    .select("user_id")
    .eq("status", "cancelled")
    .lte("next_billing_at", now);

  const expired = expiredSubs ?? [];
  for (const sub of expired) {
    try {
      await expireSub(db, sub.user_id, now);
    } catch (e) {
      console.error(`[cron/billing] 만료 다운그레이드 실패 userId=${sub.user_id}:`, e);
      problems.push(`해지 만료 처리 실패: 회원 ${sub.user_id} · ${String(e)}`);
    }
  }

  // ── 2. 결제일이 지난 active 구독 → PG별로 결제 실행 ──────────────────
  const { data: dueSubscriptions, error } = await db
    .from("subscriptions")
    .select("*")
    .eq("status", "active")
    .lte("next_billing_at", now)
    .not("billing_key", "is", null)
    .neq("billing_key", "");

  if (error) {
    console.error("[cron/billing] DB 조회 실패:", error);
    await sendBillingAlert("정기결제 크론 DB 조회 실패", [`${error.code ?? ""} ${error.message}`, ...problems, "", ...teambibl.mailLines]);
    return NextResponse.json({ error: "DB error" }, { status: 500 });
  }

  const results: Result[] = [];
  const graceExpired: string[] = [];

  for (const sub of dueSubscriptions ?? []) {
    const before = results.length;
    const isPortone = (sub.billing_key as string).startsWith(PORTONE_BILLING_KEY_PREFIX);
    if (isPortone) {
      await chargePortone(sub, db, now, results);
    } else {
      await chargeToss(sub, db, now, results);
    }

    // 결제가 안 됐고 결제일부터 유예 기간이 지났으면 플랜을 내린다(유예 중에는 매일 다시 시도)
    const r = results[before];
    const overdueDays = (Date.now() - new Date(sub.next_billing_at).getTime()) / DAY_MS;
    if (r && r.status !== "success" && overdueDays >= GRACE_DAYS) {
      try {
        await expireSub(db, sub.user_id, now);
        graceExpired.push(sub.user_id);
        r.status += "+expired";
      } catch (e) {
        problems.push(`결제 실패 후 만료 처리 실패: 회원 ${sub.user_id} · ${String(e)}`);
      }
    }
  }

  console.log(`[cron/billing] 완료: expired=${expired.length}, charged=${results.length}, graceExpired=${graceExpired.length}`, results);
  console.log(`[cron/billing] 팀비블: ended=${teambibl.ended}`, teambibl.results);

  // ── 3. 알릴 일이 있으면 소유자에게 요약 메일 ─────────────────────────
  const failed = results.filter((r) => !r.status.startsWith("success"));
  if (problems.length || failed.length || teambibl.mailLines.length) {
    const lines: string[] = [];
    if (problems.length) lines.push("■ 점검에서 발견된 문제", ...problems, "");
    if (failed.length) {
      lines.push(`■ 갱신 결제 실패 ${failed.length}건 (결제일부터 ${GRACE_DAYS}일 동안 매일 다시 시도, 그 뒤 무료로 전환)`);
      for (const f of failed) {
        lines.push(`회원 ${f.userId} · ${f.pg ?? ""} · ${f.status} · ${f.reason ?? ""}`);
      }
      lines.push("");
    }
    lines.push(`성공 ${results.length - failed.length}건 · 해지 만료 ${expired.length}건`);
    if (teambibl.mailLines.length) lines.push("", ...teambibl.mailLines);
    await sendBillingAlert(
      problems.length
        ? "결제 시스템 점검에서 문제 발견"
        : failed.length
          ? `갱신 결제 실패 ${failed.length}건`
          : "팀비블 멤버십 결제 알림",
      lines
    );
  }

  return NextResponse.json({
    ok: true,
    expired: expired.length,
    processed: results.length,
    graceExpired: graceExpired.length,
    problems: problems.length,
    results,
    teambibl: { ended: teambibl.ended, results: teambibl.results },
  });
}

// ─────────────────────────────────────────────────────────────
// Toss 결제 실행
// ─────────────────────────────────────────────────────────────
async function chargeToss(
  sub: Record<string, string>,
  db: Db,
  now: string,
  results: Result[]
) {
  const plan     = sub.plan as TossPlanKey;
  const planData = TOSS_PLANS[plan];

  if (!planData) {
    results.push({ userId: sub.user_id, status: "skipped", pg: "toss", reason: "unknown plan" });
    return;
  }

  // period에 따라 결제 금액 결정 (기본값: yearly로 안전하게 처리)
  const period = sub.period === "monthly" ? "monthly" : "yearly";
  const chargeAmount = period === "yearly" ? planData.yearlyAmount : planData.monthlyAmount;
  const orderNameSuffix = period === "yearly" ? " (연간)" : " (월간)";

  const secretKey = process.env.TOSS_SECRET_KEY || "";
  const base64    = Buffer.from(`${secretKey}:`).toString("base64");
  const dateSuffix = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const orderId    = `billing_renewal_${sub.user_id}_${plan}_${dateSuffix}`;

  try {
    // Get email from profiles table
    const { data: profile } = await db.from("profiles").select("email").eq("id", sub.user_id).single();
    const customerEmail = profile?.email ?? "";

    const chargeRes = await fetch(
      `https://api.tosspayments.com/v1/billing/${sub.billing_key}`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${base64}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          customerKey: sub.customer_key || sub.user_id,
          amount: chargeAmount,
          orderId,
          orderName: planData.orderName + orderNameSuffix,
          customerEmail,
        }),
      }
    );

    const chargeData = await chargeRes.json();

    if (!chargeRes.ok) {
      console.error(`[cron/billing/toss] 결제 실패 userId=${sub.user_id}:`, chargeData);
      await insertPayment({ userId: sub.user_id, plan, amount: chargeAmount, orderId, status: "failed", raw: chargeData });
      results.push({ userId: sub.user_id, status: "failed", pg: "toss", reason: chargeData.message });
      return;
    }

    // 다음 갱신 시점: 원래 결제일 기준 yearly = +12개월, monthly = +1개월
    const nextBillingAt = nextBillingFrom(sub.next_billing_at, period);

    const { error: subErr } = await db.from("subscriptions").update({ next_billing_at: nextBillingAt, updated_at: now }).eq("user_id", sub.user_id);
    if (subErr) {
      // 다음 결제일이 안 바뀌면 내일 또 청구된다. 주문번호가 날짜별이라 같은 날 중복은 PG가 막지만 사람이 봐야 한다
      await sendBillingAlert("갱신 결제 후 다음 결제일 저장 실패 — 중복 청구 위험", [
        `회원 ID: ${sub.user_id}`,
        `플랜: ${plan} (${period === "monthly" ? "월간" : "연간"}) / 금액: ${chargeAmount.toLocaleString("ko-KR")}원`,
        `오류: ${subErr.code ?? ""} ${subErr.message}`,
      ]);
    }
    await insertPayment({ userId: sub.user_id, plan, amount: chargeAmount, orderId, paymentKey: chargeData.paymentKey, status: "success", raw: chargeData });

    results.push({ userId: sub.user_id, status: "success", pg: "toss" });
  } catch (e) {
    console.error(`[cron/billing/toss] 예외 userId=${sub.user_id}:`, e);
    results.push({ userId: sub.user_id, status: "error", pg: "toss", reason: String(e) });
  }
}

// ─────────────────────────────────────────────────────────────
// PortOne 결제 실행
// ─────────────────────────────────────────────────────────────
async function chargePortone(
  sub: Record<string, string>,
  db: Db,
  now: string,
  results: Result[]
) {
  const plan     = sub.plan as PortonePlanKey;
  const planData = PORTONE_PLANS[plan];

  if (!planData) {
    results.push({ userId: sub.user_id, status: "skipped", pg: "portone", reason: "unknown plan" });
    return;
  }

  const apiSecret = PORTONE_API_SECRET;
  if (!apiSecret) {
    results.push({ userId: sub.user_id, status: "skipped", pg: "portone", reason: "PORTONE_API_SECRET not set" });
    return;
  }

  // period에 따라 결제 금액 결정 (기본값: yearly)
  const period = sub.period === "monthly" ? "monthly" : "yearly";
  const chargeAmount = period === "yearly" ? planData.yearlyAmount : planData.monthlyAmount;
  const orderNameSuffix = period === "yearly" ? " (연간)" : " (월간)";

  // "portone:" prefix 제거하여 실제 빌링키 추출
  const actualBillingKey = (sub.billing_key as string).slice(PORTONE_BILLING_KEY_PREFIX.length);
  const dateSuffix       = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const paymentId        = `portone_renewal_${sub.user_id}_${plan}_${dateSuffix}`;

  try {
    // Get user info from profiles table
    const { data: profile } = await db.from("profiles").select("email, first_name").eq("id", sub.user_id).single();
    const email    = profile?.email ?? "";
    const fullName = profile?.first_name || "고객";

    const chargeRes = await fetch(
      `https://api.portone.io/payments/${encodeURIComponent(paymentId)}/billing-key`,
      {
        method: "POST",
        headers: {
          Authorization: `PortOne ${apiSecret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          billingKey: actualBillingKey,
          orderName: planData.orderName + orderNameSuffix,
          amount:    { total: chargeAmount },
          currency:  "KRW",
          customer: {
            id:    sub.user_id,
            name:  { full: fullName },
            email,
          },
        }),
      }
    );

    const chargeData = await chargeRes.json();

    if (!chargeRes.ok) {
      console.error(`[cron/billing/portone] 결제 실패 userId=${sub.user_id}:`, chargeData);
      await insertPayment({ userId: sub.user_id, plan, amount: chargeAmount, orderId: paymentId, status: "failed", raw: chargeData });
      results.push({ userId: sub.user_id, status: "failed", pg: "portone", reason: chargeData.message });
      return;
    }

    // 다음 갱신 시점: 원래 결제일 기준 yearly = +12개월, monthly = +1개월
    const nextBillingAt = nextBillingFrom(sub.next_billing_at, period);

    const { error: subErr } = await db.from("subscriptions").update({ next_billing_at: nextBillingAt, updated_at: now }).eq("user_id", sub.user_id);
    if (subErr) {
      // 다음 결제일이 안 바뀌면 내일 또 청구된다. 주문번호가 날짜별이라 같은 날 중복은 PG가 막지만 사람이 봐야 한다
      await sendBillingAlert("갱신 결제 후 다음 결제일 저장 실패 — 중복 청구 위험", [
        `회원 ID: ${sub.user_id}`,
        `플랜: ${plan} (${period === "monthly" ? "월간" : "연간"}) / 금액: ${chargeAmount.toLocaleString("ko-KR")}원`,
        `오류: ${subErr.code ?? ""} ${subErr.message}`,
      ]);
    }
    await insertPayment({ userId: sub.user_id, plan, amount: chargeAmount, orderId: paymentId, paymentKey: chargeData.id ?? paymentId, status: "success", raw: chargeData });

    results.push({ userId: sub.user_id, status: "success", pg: "portone" });
  } catch (e) {
    console.error(`[cron/billing/portone] 예외 userId=${sub.user_id}:`, e);
    results.push({ userId: sub.user_id, status: "error", pg: "portone", reason: String(e) });
  }
}
