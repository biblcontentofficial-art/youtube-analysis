"use client";

/**
 * 주제별 활용. 처음에는 주제 카드 격자, 주제를 누르면 그 주제의 이번 회차 예시(썸네일 · 사진 · 제목)와 지난 회차 예시를 보여 준다.
 * 예시 문구는 마지막 줄만 흰색(지금 쓸 것), 앞줄은 fg-3.
 */
import { useRef, useState } from "react";
import Link from "next/link";
import { cx } from "@/components/ui/button";
import { copyLines, type StudyTopic, type StudyUse, type TopicHistoryItem } from "@/lib/study";

function Lines({ use, size }: { use: StudyUse; size: "card" | "detail" }) {
  const lines = copyLines(use);
  return (
    <p className={size === "detail" ? "text-h4 md:text-title" : "text-ui font-bold"}>
      {lines.map((t, i) => (
        <span key={i} className={cx("block", i === lines.length - 1 ? "text-fg" : "text-fg-3")}>
          {t}
        </span>
      ))}
    </p>
  );
}

const TAG = "inline-flex shrink-0 items-center rounded-md border border-line-strong px-1.5 py-0.5 text-micro text-fg-2";

export default function TopicExplorer({
  episodeNo,
  uses,
  topics,
  history,
}: {
  episodeNo: number;
  uses: StudyUse[];
  topics: StudyTopic[];
  history: Record<string, TopicHistoryItem[]>;
}) {
  const [slug, setSlug] = useState<string | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const bySlug = new Map(uses.map((u) => [u.slug, u]));
  // topics.json 순서대로, 이번 회차에 예시가 있는 주제만
  const ordered = topics.map((t) => bySlug.get(t.slug)).filter((u): u is StudyUse => !!u);
  const missing = topics.filter((t) => !bySlug.has(t.slug));

  const select = (next: string | null) => {
    setSlug(next);
    // 고른 주제가 화면 위로 오게 한다(네비 높이만큼 여백은 scroll-mt 로)
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  const current = slug ? bySlug.get(slug) : undefined;
  const past = slug ? (history[slug] ?? []).filter((h) => h.no !== episodeNo) : [];

  return (
    <div ref={topRef} className="mt-8 scroll-mt-[calc(var(--nav-h,64px)+16px)]">
      {current ? (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => select(null)}
              className="inline-flex h-11 items-center gap-1 rounded-control pr-3 text-body-sm font-medium text-fg-3 transition-colors duration-150 hover:text-fg"
            >
              <span aria-hidden="true">←</span> 전체 주제
            </button>
          </div>

          <article className="mt-2 rounded-panel border border-line bg-surface p-6 md:p-8">
            <h3 className="flex flex-wrap items-center gap-2 text-ui font-bold text-fg">
              {current.topic}
              <span className={TAG}>{current.kind}</span>
            </h3>
            <dl className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
              <div>
                <dt className="text-micro text-fg-3">썸네일 문구</dt>
                <dd className="mt-2">
                  <Lines use={current} size="detail" />
                </dd>
              </div>
              <div className="grid gap-5">
                <div>
                  <dt className="text-micro text-fg-3">사진</dt>
                  <dd className="mt-1.5 text-body-sm text-fg-2">{current.shot}</dd>
                </div>
                <div>
                  <dt className="text-micro text-fg-3">제목</dt>
                  <dd className="mt-1.5 text-body-sm font-semibold text-fg">{current.title}</dd>
                </div>
              </div>
            </dl>
          </article>

          {past.length > 0 && (
            <div className="mt-10">
              <h3 className="text-ui font-bold text-fg">{current.topic}, 지난 회차 문구</h3>
              <ul className="mt-4 grid gap-3 md:grid-cols-2">
                {past.map((h) => (
                  <li key={h.no} className="rounded-card border border-line bg-surface p-5">
                    <Link
                      href={`/study?ep=${h.no}`}
                      className="tnum inline-flex min-h-11 items-center text-caption text-fg-3 underline decoration-fg-4 underline-offset-2 transition-colors duration-150 hover:text-fg"
                    >
                      {h.no}회 · {h.structure}
                    </Link>
                    <div className="mt-1">
                      <Lines use={h.use} size="card" />
                    </div>
                    <p className="mt-3 text-body-sm text-fg-2">{h.use.title}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-10">
            <h3 className="text-caption text-fg-3">다른 주제</h3>
            <ul className="mt-3 flex flex-wrap gap-2">
              {ordered.map((u) => (
                <li key={u.slug}>
                  <button
                    type="button"
                    aria-pressed={u.slug === slug}
                    onClick={() => select(u.slug)}
                    className="inline-flex h-11 items-center rounded-control border border-line px-3 text-body-sm font-medium text-fg-2 transition-colors duration-150 hover:border-line-hover hover:text-fg aria-pressed:border-accent aria-pressed:font-semibold aria-pressed:text-fg"
                  >
                    {u.topic}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {ordered.map((u) => (
              <li key={u.slug}>
                <button
                  type="button"
                  onClick={() => select(u.slug)}
                  className="group flex h-full w-full flex-col justify-between gap-6 rounded-card border border-line bg-surface p-5 text-left transition-colors duration-150 hover:border-line-hover"
                >
                  <span className="flex w-full items-center justify-between gap-3 text-caption text-fg-2">
                    {u.topic}
                    <span aria-hidden="true" className="text-fg-3 transition-transform duration-150 group-hover:translate-x-0.5">
                      →
                    </span>
                  </span>
                  <Lines use={u} size="card" />
                </button>
              </li>
            ))}
          </ul>
          {missing.length > 0 && (
            <p className="mt-4 text-caption text-fg-3">
              이번 구조와 잘 맞지 않아 {missing.map((t) => t.topic).join(", ")} 주제는 뺐습니다.
            </p>
          )}
        </>
      )}
    </div>
  );
}
