/**
 * 관리자 팀비블 멤버십 관리(isAdmin 만). /admin/courses 화면이 부른다.
 * POST /api/admin/teambibl/membership
 *   { action: "cancel", userId }                         해지(이번 기간 끝까지 유지, 다음 결제 없음)
 *   { action: "resume", userId }                         해지 취소(기간이 남았고 카드가 있을 때)
 *   { action: "extend", userId, endDate: "YYYY-MM-DD" }  끝나는 날 바꾸기(자동 결제 중이면 그날 청구, 아니면 결제 없이 그날까지)
 *   { action: "refund", userId, paymentId, amount?, reason }  결제 한 건 취소(토스·포트원) + 멤버십 종료
 * 사이트 요금제(subscriptions · profiles.plan)는 건드리지 않는다. 사이트 요금제 환불은 /api/admin/users/[id]/refund.
 */
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/courseAdmin";
import { kstEndOfDate } from "@/lib/teambibl";
import { cancelMembership, extendMembership, refundTeambiblPayment, resumeMembership } from "@/lib/teambiblBilling";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.status === 401 ? "Unauthorized" : "Forbidden" }, { status: guard.status });
  }
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) {
    return NextResponse.json({ error: "잘못된 요청" }, { status: 415 });
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "요청 형식이 올바르지 않습니다" }, { status: 400 });
  }
  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!UUID.test(userId)) return NextResponse.json({ error: "회원 ID 가 올바르지 않습니다" }, { status: 400 });

  switch (body.action) {
    case "cancel": {
      const r = await cancelMembership(userId);
      return r.ok ? NextResponse.json({ ok: true, activeUntil: r.activeUntil }) : NextResponse.json({ error: r.error }, { status: 400 });
    }
    case "resume": {
      const r = await resumeMembership(userId);
      return r.ok ? NextResponse.json({ ok: true, nextBillingAt: r.nextBillingAt }) : NextResponse.json({ error: r.error }, { status: 400 });
    }
    case "extend": {
      const end = typeof body.endDate === "string" ? kstEndOfDate(body.endDate) : null;
      if (!end) return NextResponse.json({ error: "끝나는 날을 골라 주세요" }, { status: 400 });
      const r = await extendMembership(userId, end);
      return r.ok ? NextResponse.json({ ok: true, status: r.status }) : NextResponse.json({ error: r.error }, { status: 400 });
    }
    case "refund": {
      const paymentId = typeof body.paymentId === "string" ? body.paymentId : "";
      if (!UUID.test(paymentId)) return NextResponse.json({ error: "환불할 결제를 골라 주세요" }, { status: 400 });
      const reason = typeof body.reason === "string" && body.reason.trim() ? body.reason.trim().slice(0, 200) : "팀비블 멤버십 환불";
      let amount: number | undefined;
      if (body.amount !== undefined && body.amount !== null && body.amount !== "") {
        amount = Number(body.amount);
        if (!Number.isInteger(amount)) return NextResponse.json({ error: "환불 금액은 원 단위 숫자로 넣어 주세요" }, { status: 400 });
      }
      const r = await refundTeambiblPayment({ userId, paymentRowId: paymentId, amount, reason });
      return r.ok ? NextResponse.json({ ok: true, refunded: r.refunded }) : NextResponse.json({ error: r.error }, { status: r.status });
    }
    default:
      return NextResponse.json({ error: "알 수 없는 요청" }, { status: 400 });
  }
}
