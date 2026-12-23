/** 전체 회차 목록. 지금 보는 회차는 흰 왼쪽 선으로 표시한다 */
import Link from "next/link";
import { cx } from "@/components/ui/button";
import type { StudyKind } from "@/lib/studyNew";
import StudyNewBadge from "./StudyNewBadge";

export interface EpisodeListItem {
  no: number;
  date: string;
  title: string;
  sub: string;
  image?: string;
}

export default function EpisodeList({
  items,
  current,
  basePath,
  kind = "thumb",
}: {
  items: EpisodeListItem[];
  current: number;
  /** '/study' · '/study/script' · '/study/aesthetic' */
  basePath: string;
  /** 새 게시물 표시를 읽을 자리 */
  kind?: StudyKind;
}) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((it) => {
        const active = it.no === current;
        return (
          <li key={it.no}>
            <Link
              href={`${basePath}?ep=${it.no}`}
              aria-current={active ? "page" : undefined}
              className={cx(
                "group flex items-center gap-4 border-l-2 py-4 pl-4 pr-2 transition-colors duration-150 hover:bg-surface",
                active ? "border-accent bg-surface" : "border-transparent",
              )}
            >
              {it.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={it.image}
                  alt=""
                  width={320}
                  height={180}
                  loading="lazy"
                  decoding="async"
                  className="hidden h-auto w-40 shrink-0 rounded-control border border-line sm:block"
                />
              ) : null}
              <span className="min-w-0">
                <span className="tnum block text-caption text-fg-3">
                  {it.no}회 · {it.date}
                  {active ? " · 지금 보는 회차" : ""}
                  <StudyNewBadge kind={kind} no={it.no} className="ml-1.5" />
                </span>
                <span className="mt-1 block text-ui font-bold text-fg">{it.title}</span>
                <span className="mt-0.5 block truncate text-body-sm text-fg-3">{it.sub}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
