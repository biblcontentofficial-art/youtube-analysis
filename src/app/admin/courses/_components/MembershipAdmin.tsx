"use client";

/**
 * 팀비블 멤버십 관리(관리자, /admin/courses 아래). 월 490,000원 정기결제 회원마다 해지·해지 취소·끝나는 날 바꾸기·환불.
 * 저장 뒤에는 router.refresh() 로 서버에서 목록을 다시 읽는다. 위험한 동작(해지·환불)은 한 번 더 눌러 확인.
 * 환불은 토스·포트원 결제 취소 + 멤버십 종료만 한다(사이트 요금제·플랜은 그대로).
 * 근거: DESIGN.md 6.7 앱 카드 · 6.9 입력 · 6.5 버튼(위험은 negative 테두리) · 6.12 배지 · 6.13 상태 메시지
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AdminMembership } from "@/lib/teambiblBilling";
import { buttonClass, cx } from "@/components/ui/button";
import { badgeClass, type BadgeTone } from "@/components/ui/badge";
import { INPUT, Label } from "@/components/ui/field";

const STATUS: Record<string, { text: string; tone: BadgeTone }> = {
  active: { text: "이용 중", tone: "accent" },
  past_due: { text: "결제 실패, 다시 시도 중", tone: "warn" },
  canceled: { text: "해지됨", tone: "neutral" },
  expired: { text: "끝남", tone: "neutral" },
};

function day(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "-"
    : d.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
}

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

type Msg = { tone: "ok" | "error"; text: string } | null;

function MemberCard({ m }: { m: AdminMembership }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [confirm, setConfirm] = useState<"cancel" | "refund" | null>(null);
  const [endDate, setEndDate] = useState("");
  const refundable = m.payments.filter((p) => p.status === "success");
  const [pickedPayment, setPaymentId] = useState(refundable[0]?.id ?? "");
  // 목록을 다시 읽은 뒤(환불 등) 고른 결제가 사라졌으면 맨 위 결제로
  const paymentId = refundable.some((p) => p.id === pickedPayment) ? pickedPayment : (refundable[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");

  const now = Date.now();
  const periodLeft = !!m.currentPeriodEnd && new Date(m.currentPeriodEnd).getTime() > now;
  const st = STATUS[m.status] ?? { text: m.status, tone: "neutral" as BadgeTone };
  const canceledEnded = m.status === "canceled" && !periodLeft;
  const selected = refundable.find((p) => p.id === paymentId);

  async function send(payload: Record<string, unknown>, okText: string) {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/teambibl/membership", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: m.userId, ...payload }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string; refunded?: number };
      if (!res.ok) {
        setMsg({ tone: "error", text: body.error ?? "처리하지 못했습니다" });
        return;
      }
      setMsg({ tone: "ok", text: body.refunded ? `${won(body.refunded)} 환불했고 멤버십을 끝냈습니다` : okText });
      setConfirm(null);
      router.refresh();
    } catch {
      setMsg({ tone: "error", text: "처리하지 못했습니다. 잠시 뒤 다시 해 주세요." });
    } finally {
      setBusy(false);
    }
  }

  const danger = cx(buttonClass({ variant: "danger", size: "sm" }), busy && "opacity-40");
  const secondary = cx(buttonClass({ variant: "secondary", size: "sm" }), busy && "opacity-40");

  return (
    <li className="rounded-card border border-line bg-surface p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 text-ui font-semibold text-fg wrap-anywhere">{m.email ?? m.userId}</p>
        <span className={badgeClass(canceledEnded ? "neutral" : st.tone)}>{canceledEnded ? "해지됨, 기간 끝" : st.text}</span>
      </div>
      <dl className="tnum mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-body-sm sm:grid-cols-4">
        <div>
          <dt className="text-caption text-fg-3">결제</dt>
          <dd className="text-fg-2">
            {m.provider === "portone" ? "포트원" : m.provider === "toss" ? "토스" : "-"} · 월 {won(m.amount)}
            {!m.hasCard && " · 카드 없음"}
          </dd>
        </div>
        <div>
          <dt className="text-caption text-fg-3">시작</dt>
          <dd className="text-fg-2">{day(m.startedAt)}</dd>
        </div>
        <div>
          <dt className="text-caption text-fg-3">이번 기간 끝</dt>
          <dd className="text-fg-2">{day(m.currentPeriodEnd)}</dd>
        </div>
        <div>
          <dt className="text-caption text-fg-3">다음 결제</dt>
          <dd className="text-fg-2">
            {m.status === "active" || m.status === "past_due" ? day(m.nextBillingAt) : "없음"}
            {m.failCount > 0 && ` · 실패 ${m.failCount}회`}
          </dd>
        </div>
      </dl>

      {m.payments.length > 0 && (
        <p className="tnum mt-3 text-caption text-fg-3">
          결제 기록{" "}
          {m.payments.map((p) => `${day(p.paidAt)} ${won(p.amount)}${p.status === "cancelled" ? "(환불)" : ""}`).join(" · ")}
        </p>
      )}

      <div className="mt-4 grid gap-4 border-t border-line pt-4 lg:grid-cols-2">
        {/* 해지·해지 취소·끝나는 날 */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {(m.status === "active" || m.status === "past_due") &&
              (confirm === "cancel" ? (
                <>
                  <button type="button" aria-disabled={busy} onClick={() => send({ action: "cancel" }, "해지했습니다. 이번 기간 끝까지 열려 있습니다")} className={danger}>
                    정말 해지
                  </button>
                  <button type="button" onClick={() => setConfirm(null)} className={buttonClass({ variant: "ghost", size: "sm" })}>
                    그만두기
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setConfirm("cancel")} className={buttonClass({ variant: "danger", size: "sm" })}>
                  해지
                </button>
              ))}
            {m.status === "canceled" && periodLeft && m.hasCard && (
              <button type="button" aria-disabled={busy} onClick={() => send({ action: "resume" }, "해지를 취소했습니다. 기간 끝나는 날 다시 결제합니다")} className={secondary}>
                해지 취소(자동 결제 다시)
              </button>
            )}
          </div>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (endDate) send({ action: "extend", endDate }, "끝나는 날을 바꿨습니다");
            }}
          >
            <div>
              <Label htmlFor={`end-${m.userId}`}>끝나는 날 바꾸기</Label>
              <input id={`end-${m.userId}`} type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={cx(INPUT, "w-44")} />
            </div>
            <button type="submit" aria-disabled={busy || !endDate} className={cx(buttonClass({ variant: "secondary" }), (busy || !endDate) && "opacity-40")}>
              저장
            </button>
            <p className="basis-full text-micro text-fg-3">
              자동 결제 중이면 그날 결제합니다. 해지했거나 끝난 회원은 결제 없이 그날까지 열립니다.
            </p>
          </form>
        </div>

        {/* 환불 */}
        <div className="space-y-3">
          {refundable.length === 0 ? (
            <p className="text-body-sm text-fg-3">환불할 수 있는 결제가 없습니다.</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor={`pay-${m.userId}`}>환불할 결제</Label>
                  <select id={`pay-${m.userId}`} value={paymentId} onChange={(e) => setPaymentId(e.target.value)} className={INPUT}>
                    {refundable.map((p) => (
                      <option key={p.id} value={p.id}>
                        {day(p.paidAt)} · {won(p.amount)} · {p.provider === "portone" ? "포트원" : "토스"}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label htmlFor={`amt-${m.userId}`}>환불 금액(원)</Label>
                  <input
                    id={`amt-${m.userId}`}
                    inputMode="numeric"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))}
                    placeholder={selected ? `비우면 전액 ${selected.amount.toLocaleString("ko-KR")}` : ""}
                    className={INPUT}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor={`why-${m.userId}`}>사유</Label>
                <input id={`why-${m.userId}`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="예: 7일 안 청약철회" className={INPUT} />
              </div>
              <p className="text-micro text-fg-3">
                진행한 1:1 컨설팅 회차만큼 빼고 넣어 주세요. 예를 들어 4회 중 1회를 했으면 {won(Math.round(((selected?.amount ?? 490000) * 3) / 4))}입니다. 환불하면 멤버십이 바로 끝나고 VOD가 닫힙니다.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {confirm === "refund" ? (
                  <>
                    <button
                      type="button"
                      aria-disabled={busy}
                      onClick={() => send({ action: "refund", paymentId, amount: amount ? Number(amount) : undefined, reason }, "환불했습니다")}
                      className={danger}
                    >
                      정말 {amount ? won(Number(amount)) : "전액"} 환불
                    </button>
                    <button type="button" onClick={() => setConfirm(null)} className={buttonClass({ variant: "ghost", size: "sm" })}>
                      그만두기
                    </button>
                  </>
                ) : (
                  <button type="button" onClick={() => setConfirm("refund")} disabled={!paymentId} className={buttonClass({ variant: "danger", size: "sm" })}>
                    환불
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <p role="status" className={cx("mt-3 text-body-sm", msg?.tone === "error" ? "text-negative" : "text-fg-2", !msg && "sr-only")}>
        {msg?.text ?? ""}
      </p>
    </li>
  );
}

export default function MembershipAdmin({ memberships }: { memberships: AdminMembership[] | null }) {
  const active = memberships?.filter((m) => m.status === "active" || m.status === "past_due").length ?? 0;
  return (
    <section aria-labelledby="membership-title" className="mt-12">
      <h2 id="membership-title" className="text-h4 text-fg">
        팀비블 멤버십 <span className="tnum text-fg-3">{memberships?.length ?? 0}</span>
      </h2>
      <p className="mt-1 text-body-sm text-fg-3">
        월 정기결제 회원입니다. 자동 결제 중 {active}명. 이번 기간이 끝나기 전에는 해지해도 VOD가 열려 있고, 환불하면 바로 끝납니다. 사이트 요금제는 바뀌지 않습니다.
      </p>
      {memberships === null ? (
        <div className="mt-4 rounded-card border border-line bg-surface p-6">
          <p className="text-ui font-semibold text-fg">멤버십 표를 읽지 못했습니다</p>
          <p className="mt-2 text-body-sm text-fg-3">
            Supabase SQL Editor 에서 supabase/migrations/courses.sql 과 teambibl_membership.sql 을 차례로 실행했는지 확인해 주세요.
          </p>
        </div>
      ) : memberships.length === 0 ? (
        <p className="mt-3 text-body-sm text-fg-3">아직 멤버십 결제가 없습니다.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {memberships.map((m) => (
            <MemberCard key={m.userId} m={m} />
          ))}
        </ul>
      )}
    </section>
  );
}
