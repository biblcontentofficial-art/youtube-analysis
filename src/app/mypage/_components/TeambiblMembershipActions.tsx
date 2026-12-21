"use client";

/**
 * 팀비블 멤버십 해지·해지 취소 버튼(마이페이지). /api/teambibl/membership 을 부르고 router.refresh() 로 카드를 다시 그린다.
 * 해지는 확인 창을 한 번 거친다(사이트 구독 취소 버튼과 같은 방식: alertdialog, 처리 중 aria-disabled, 실패는 창 안에).
 * 사이트 요금제 구독 취소(CancelSubscriptionButton)와 따로 돈다.
 */
import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "@/components/ui/dialog";
import { DIALOG_ACTIONS, DIALOG_DESCRIPTION, DIALOG_TITLE } from "@/components/ui/dialog-classes";
import { buttonClass, cx } from "@/components/ui/button";
import { WarningIcon } from "@/components/ui/icons";

async function post(action: "cancel" | "resume"): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch("/api/teambibl/membership", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action }),
  });
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  return { ok: res.ok, error: body.error };
}

export default function TeambiblMembershipActions({
  canCancel,
  canResume,
  pastDue,
  periodEnd,
}: {
  canCancel: boolean;
  canResume: boolean;
  pastDue: boolean;
  periodEnd: string;
}) {
  const router = useRouter();
  const titleId = useId();
  const descId = useId();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  async function run(action: "cancel" | "resume") {
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      const r = await post(action);
      if (!r.ok) {
        setError(r.error ?? "처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
        return;
      }
      setOpen(false);
      setStatus(action === "cancel" ? "멤버십을 해지했습니다." : "해지를 취소했습니다. 자동 결제가 이어집니다.");
      router.refresh();
    } catch {
      setError("처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {canCancel && (
        <button type="button" onClick={() => { setError(null); setOpen(true); }} className={buttonClass({ variant: "secondary", size: "sm" })}>
          멤버십 해지
        </button>
      )}
      {canResume && (
        <button
          type="button"
          onClick={() => run("resume")}
          aria-disabled={loading || undefined}
          aria-busy={loading || undefined}
          className={cx(buttonClass({ variant: "secondary", size: "sm" }), loading && "opacity-40")}
        >
          {loading ? "처리 중..." : "해지 취소"}
        </button>
      )}
      <p role="status" className={status || (error && !open) ? "basis-full text-body-sm text-fg-3" : "sr-only"}>
        {status || (!open && error) || ""}
      </p>

      {canCancel && (
        <Dialog
          open={open}
          onClose={() => !loading && setOpen(false)}
          dismissible={!loading}
          role="alertdialog"
          labelledBy={titleId}
          describedBy={descId}
        >
          <h2 id={titleId} className={DIALOG_TITLE}>
            팀비블 멤버십을 해지할까요?
          </h2>
          <p id={descId} className={DIALOG_DESCRIPTION}>
            {pastDue
              ? "해지하면 결제를 다시 시도하지 않고 VOD가 바로 닫힙니다."
              : `해지해도 ${periodEnd}까지 VOD와 컨설팅을 이용할 수 있고, 그 뒤로는 결제되지 않습니다. 기간이 끝나기 전에는 해지를 취소할 수 있습니다.`}
          </p>
          {error && (
            <p role="alert" className="mt-4 flex gap-2 text-body-sm text-negative">
              <WarningIcon size={16} className="mt-0.5" />
              <span className="min-w-0 flex-1">{error}</span>
            </p>
          )}
          <div className={DIALOG_ACTIONS}>
            <button type="button" data-autofocus onClick={() => setOpen(false)} disabled={loading} className={buttonClass({ variant: "secondary" })}>
              돌아가기
            </button>
            <button
              type="button"
              onClick={() => run("cancel")}
              aria-disabled={loading || undefined}
              aria-busy={loading || undefined}
              className={cx(buttonClass({ variant: "danger" }), "aria-disabled:opacity-40")}
            >
              {loading ? "처리 중..." : "멤버십 해지"}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
