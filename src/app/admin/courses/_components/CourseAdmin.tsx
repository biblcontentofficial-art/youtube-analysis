"use client";

/**
 * 강의 수강 관리 화면(관리자). 이메일 여러 개를 붙여 넣어 VOD 를 열고(라이브클래스 기존 수강생 옮기기),
 * 목록에서 하나씩 닫는다. 저장 뒤에는 router.refresh() 로 서버에서 목록을 다시 읽는다.
 * 근거: DESIGN.md 6.9 입력 · 6.10 표 · 6.5 버튼(위험은 negative 테두리) · 6.13 상태 메시지
 */
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { CourseAdminData } from "@/lib/courseAdmin";
import { buttonClass, cx } from "@/components/ui/button";
import { badgeClass } from "@/components/ui/badge";
import { INPUT, Label, TEXTAREA } from "@/components/ui/field";
import { TABLE, TD, TH_PREVIEW } from "@/components/ui/table";

type GrantRow = { email: string; result: "enrolled" | "pending" | "invalid" | "error" };

const RESULT_TEXT: Record<GrantRow["result"], string> = {
  enrolled: "가입 회원, 바로 열림",
  pending: "아직 가입 전, 첫 로그인 때 열림",
  invalid: "이메일 형식이 아님",
  error: "저장 실패",
};

const SOURCE_TEXT: Record<string, string> = { admin: "관리자 등록", liveklass: "라이브클래스", toss: "결제" };
const STATUS_TEXT: Record<string, string> = { active: "열림", revoked: "닫음", refunded: "환불" };

function day(iso: string | null): string {
  if (!iso) return "기한 없음";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "-"
    : d.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });
}

function isPast(iso: string | null): boolean {
  return !!iso && new Date(iso).getTime() <= Date.now();
}

export default function CourseAdmin({ data }: { data: CourseAdminData }) {
  const router = useRouter();
  const slug = data.course.slug;
  const [emails, setEmails] = useState("");
  const [source, setSource] = useState<"liveklass" | "admin">("liveklass");
  const [endDate, setEndDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [results, setResults] = useState<GrantRow[]>([]);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  const active = data.enrollments.filter((e) => e.status === "active" && !isPast(e.expiresAt)).length;
  const waiting = data.pending.filter((p) => !p.claimedAt).length;

  async function grant(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    setResults([]);
    try {
      const res = await fetch("/api/admin/courses/enrollments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ course: slug, emails, source, expiresAt: endDate || null, note }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ tone: "error", text: body.error ?? "저장하지 못했습니다" });
        return;
      }
      const rows: GrantRow[] = body.results ?? [];
      setResults(rows);
      const okCount = rows.filter((r) => r.result === "enrolled" || r.result === "pending").length;
      setMessage({ tone: okCount === rows.length ? "ok" : "error", text: `${rows.length}명 중 ${okCount}명을 저장했습니다` });
      if (okCount === rows.length) setEmails("");
      router.refresh();
    } catch {
      setMessage({ tone: "error", text: "저장하지 못했습니다. 잠시 뒤 다시 해 주세요." });
    } finally {
      setBusy(false);
    }
  }

  async function revoke(key: string, payload: { email?: string | null; userId?: string }) {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/courses/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ course: slug, ...payload }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) setMessage({ tone: "error", text: body.error ?? "닫지 못했습니다" });
      else
        setMessage({
          tone: "ok",
          text: payload.userId ? `${payload.email ?? "회원"}의 VOD를 닫았습니다` : `${payload.email}의 사전 등록을 지웠습니다`,
        });
      setConfirmKey(null);
      router.refresh();
    } catch {
      setMessage({ tone: "error", text: "닫지 못했습니다. 잠시 뒤 다시 해 주세요." });
    } finally {
      setBusy(false);
    }
  }

  // 닫기 버튼 → 한 번 더 눌러 확인(목록 행마다)
  function revokeCell(k: string, payload: { email?: string | null; userId?: string }, label = "닫기") {
    if (confirmKey !== k) {
      return (
        <button
          type="button"
          onClick={() => setConfirmKey(k)}
          className={buttonClass({ variant: "danger", size: "sm" })}
        >
          {label}
        </button>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => revoke(k, payload)}
          aria-disabled={busy}
          className={cx(buttonClass({ variant: "danger", size: "sm" }), busy && "opacity-40")}
        >
          정말 {label}
        </button>
        <button type="button" onClick={() => setConfirmKey(null)} className={buttonClass({ variant: "ghost", size: "sm" })}>
          취소
        </button>
      </span>
    );
  }

  return (
    <div className="mt-6 space-y-10">
      {/* 강의 요약 */}
      <section className="rounded-card border border-line bg-surface p-5 md:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="text-ui font-semibold text-fg">{data.course.title}</h2>
          <Link href={`/classroom/${slug}`} className="inline-flex h-11 items-center gap-1.5 text-body-sm font-semibold text-fg hover:text-fg-2">
            강의실 보기 <span aria-hidden="true">→</span>
          </Link>
        </div>
        <p className="tnum mt-2 text-body-sm text-fg-2">
          강의 {data.stats?.lessons ?? 0}개 · 영상 ID 들어간 강의 {data.stats?.withVideo ?? 0}개 · 열린 수강 등록 {active}명 · 가입 기다리는 사전 등록 {waiting}명
        </p>
        <p className="mt-1 text-caption text-fg-3">
          월 멤버십 결제 회원은 결제 기간 동안 저절로 열리며 이 목록에는 나오지 않습니다.
        </p>
      </section>

      {/* 열기 */}
      <section aria-labelledby="grant-title">
        <h2 id="grant-title" className="text-h4 text-fg">
          이메일로 VOD 열기
        </h2>
        <p className="mt-1 text-body-sm text-fg-3">
          가입한 이메일은 바로 열리고, 아직 가입 전인 이메일은 같은 이메일로 처음 로그인할 때 열립니다. 이미 있는 이메일을 다시 넣으면 기간과 출처를 새 값으로 바꿉니다.
        </p>
        <form onSubmit={grant} className="mt-4 grid gap-4 rounded-card border border-line bg-surface p-5 md:p-6 lg:grid-cols-2">
          <div className="lg:row-span-2">
            <Label htmlFor="grant-emails">이메일</Label>
            <textarea
              id="grant-emails"
              value={emails}
              onChange={(e) => setEmails(e.target.value)}
              rows={8}
              required
              placeholder={"한 줄에 하나씩, 여러 명을 한 번에 넣을 수 있습니다"}
              className={cx(TEXTAREA, "min-h-48")}
            />
          </div>
          <div>
            <Label htmlFor="grant-source">출처</Label>
            <select
              id="grant-source"
              value={source}
              onChange={(e) => setSource(e.target.value === "admin" ? "admin" : "liveklass")}
              className={INPUT}
            >
              <option value="liveklass">라이브클래스 기존 수강생</option>
              <option value="admin">관리자 등록</option>
            </select>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="grant-end">끝나는 날</Label>
              <input id="grant-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={INPUT} />
              <p className="mt-1.5 text-micro text-fg-3">비우면 기한 없이 열립니다</p>
            </div>
            <div>
              <Label htmlFor="grant-note">메모</Label>
              <input
                id="grant-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={200}
                placeholder="4기 수강생처럼 짧게"
                className={INPUT}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 lg:col-span-2">
            <button type="submit" aria-disabled={busy} aria-busy={busy} className={cx(buttonClass({ variant: "primary" }), busy && "opacity-40")}>
              VOD 열기
            </button>
            <p role="status" className={cx("text-body-sm", message?.tone === "error" ? "text-negative" : "text-fg-2")}>
              {message?.text ?? ""}
            </p>
          </div>
        </form>
        {results.length > 0 && (
          <ul className="mt-3 divide-y divide-line-soft rounded-card border border-line bg-surface px-5">
            {results.map((r) => (
              <li key={r.email} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-body-sm">
                <span className="text-fg wrap-anywhere">{r.email}</span>
                <span className={r.result === "enrolled" || r.result === "pending" ? "text-fg-2" : "text-negative"}>
                  {RESULT_TEXT[r.result]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 수강 등록 목록 */}
      <section aria-labelledby="enroll-title">
        <h2 id="enroll-title" className="text-h4 text-fg">
          수강 등록 <span className="tnum text-fg-3">{data.enrollments.length}</span>
        </h2>
        {data.enrollments.length === 0 ? (
          <p className="mt-3 text-body-sm text-fg-3">아직 수강 등록이 없습니다.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className={cx(TABLE, "min-w-[760px]")}>
              <thead>
                <tr>
                  <th scope="col" className={cx(TH_PREVIEW, "w-[34%]")}>이메일</th>
                  <th scope="col" className={TH_PREVIEW}>출처</th>
                  <th scope="col" className={TH_PREVIEW}>상태</th>
                  <th scope="col" className={TH_PREVIEW}>끝나는 날</th>
                  <th scope="col" className={TH_PREVIEW}>메모</th>
                  <th scope="col" className={cx(TH_PREVIEW, "w-44 text-right")}>
                    <span className="sr-only">동작</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.enrollments.map((e) => {
                  const expired = e.status === "active" && isPast(e.expiresAt);
                  return (
                    <tr key={e.userId}>
                      <td className={cx(TD, "pr-3 text-body-sm text-fg wrap-anywhere")}>{e.email ?? e.userId}</td>
                      <td className={cx(TD, "text-body-sm text-fg-2")}>{SOURCE_TEXT[e.source] ?? e.source}</td>
                      <td className={TD}>
                        <span className={badgeClass(e.status === "active" && !expired ? "accent" : "neutral")}>
                          {expired ? "기간 끝" : (STATUS_TEXT[e.status] ?? e.status)}
                        </span>
                      </td>
                      <td className={cx(TD, "tnum text-body-sm text-fg-2")}>{day(e.expiresAt)}</td>
                      <td className={cx(TD, "truncate pr-3 text-body-sm text-fg-3")} title={e.note ?? undefined}>
                        {e.note ?? ""}
                      </td>
                      <td className={cx(TD, "text-right")}>
                        {e.status === "active" && revokeCell(`e:${e.userId}`, { userId: e.userId, email: e.email })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 사전 등록 목록 */}
      <section aria-labelledby="pending-title">
        <h2 id="pending-title" className="text-h4 text-fg">
          사전 등록 <span className="tnum text-fg-3">{data.pending.length}</span>
        </h2>
        <p className="mt-1 text-body-sm text-fg-3">아직 가입하지 않은 이메일입니다. 같은 이메일로 처음 로그인하면 수강 등록으로 옮겨집니다.</p>
        {data.pending.length === 0 ? (
          <p className="mt-3 text-body-sm text-fg-3">사전 등록이 없습니다.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className={cx(TABLE, "min-w-[760px]")}>
              <thead>
                <tr>
                  <th scope="col" className={cx(TH_PREVIEW, "w-[34%]")}>이메일</th>
                  <th scope="col" className={TH_PREVIEW}>출처</th>
                  <th scope="col" className={TH_PREVIEW}>상태</th>
                  <th scope="col" className={TH_PREVIEW}>끝나는 날</th>
                  <th scope="col" className={TH_PREVIEW}>넣은 날</th>
                  <th scope="col" className={cx(TH_PREVIEW, "w-44 text-right")}>
                    <span className="sr-only">동작</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.pending.map((p) => (
                  <tr key={p.email}>
                    <td className={cx(TD, "pr-3 text-body-sm text-fg wrap-anywhere")}>{p.email}</td>
                    <td className={cx(TD, "text-body-sm text-fg-2")}>{SOURCE_TEXT[p.source] ?? p.source}</td>
                    <td className={TD}>
                      <span className={badgeClass(p.claimedAt ? "neutral" : "accent")}>{p.claimedAt ? "옮김" : "가입 기다림"}</span>
                    </td>
                    <td className={cx(TD, "tnum text-body-sm text-fg-2")}>{day(p.expiresAt)}</td>
                    <td className={cx(TD, "tnum text-body-sm text-fg-3")}>{day(p.createdAt)}</td>
                    <td className={cx(TD, "text-right")}>
                      {!p.claimedAt && revokeCell(`p:${p.email}`, { email: p.email }, "지우기")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
