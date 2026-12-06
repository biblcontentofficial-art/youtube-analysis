"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { cx } from "@/components/ui/button";

export interface UsageData {
  used: number;
  limit: number;
  plan: string;
  unlimited: boolean;
}

/** 검색 완료 때 이 이벤트가 오면 남은 횟수를 다시 읽는다(NavigationLoader 가 /search?q= 이동이 끝나면 보낸다) */
export const SEARCH_COMPLETE_EVENT = "bibl:search-complete";

/** 상자 모양(DESIGN 6.12 남은 횟수). 기능 색은 5회 이하 caution · 0회 negative, 평소 fg-2 */
const BADGE_BOX =
  "tnum inline-flex h-8 items-center whitespace-nowrap rounded-control border px-2.5 text-micro transition-colors duration-150";

/** 남은 횟수가 이 값 이하면 배지를 caution 색으로 */
export const LOW_REMAINING = 5;

/**
 * 영상 검색 남은 횟수(표시용 GET /api/usage, 검색 차감과 무관). enabled=false(로그아웃)면 읽지 않고 null.
 * 다시 읽는 때: /search 를 떠날 때, 검색 완료 이벤트. 메뉴를 누를 때마다 다시 읽지 않는다(인증·Redis 호출 절약).
 */
export function useSearchUsage(enabled: boolean): UsageData | null {
  const [usage, setUsage] = useState<UsageData | null>(null);
  const pathname = usePathname();
  const prevPath = useRef(pathname);

  useEffect(() => {
    if (!enabled) {
      setUsage(null);
      return;
    }
    let alive = true;
    const load = () => {
      fetch("/api/usage")
        .then((r) => r.json())
        .then((d: UsageData) => { if (alive) setUsage(d); })
        .catch(() => {});
    };
    load();
    window.addEventListener(SEARCH_COMPLETE_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(SEARCH_COMPLETE_EVENT, load);
    };
  }, [enabled]);

  // /search 를 떠날 때 한 번 다시 읽는다
  useEffect(() => {
    const was = prevPath.current;
    prevPath.current = pathname;
    if (enabled && was === "/search" && pathname !== "/search") {
      fetch("/api/usage")
        .then((r) => r.json())
        .then((d: UsageData) => setUsage(d))
        .catch(() => {});
    }
  }, [pathname, enabled]);

  return usage;
}

/**
 * 결제가 필요한 사람인지: 무제한이 아니고 검색 횟수를 다 쓴 사람(무료는 하루 2회라 '몇 회 이하' 기준이면 늘 보이게 된다).
 * 네비 '요금제' 는 이 사람에게만 보인다(소유자 요청 2026-12-06: 그냥 들어온 사람에게는 숨김).
 * 기준을 바꾸려면 이 함수만 고치면 된다(상단 메뉴·전체 메뉴 시트가 함께 따른다).
 */
export function needsUpgrade(usage: UsageData | null): boolean {
  if (!usage || usage.unlimited || typeof usage.limit !== "number" || typeof usage.used !== "number") return false;
  return usage.limit - usage.used <= 0;
}

/**
 * 네비 남은 횟수 배지(로그인 상태에서만 그린다). 누름 영역 44px, 누르면 요금제(무제한은 마이페이지).
 * 값은 SiteNav 가 useSearchUsage 로 읽어 넘긴다(네비 '요금제' 노출과 같은 값을 쓰려고).
 */
export default function SearchUsageBadge({ usage }: { usage: UsageData | null }) {
  const wrap = "group hidden h-11 shrink-0 items-center px-1 sm:inline-flex";

  // 자리 폭은 늘 가장 긴 라벨 폭으로 잡는다(조회 전후·라벨이 바뀌어도 네비 오른쪽이 밀리지 않게). 배지는 오른쪽 정렬
  const slot = (badge: ReactNode) => (
    <span className="grid items-center justify-items-end">
      <span aria-hidden="true" className={cx(BADGE_BOX, "invisible font-semibold [grid-area:1/1]")}>
        한도 초과 · 업그레이드
      </span>
      {badge}
    </span>
  );
  const cell = "[grid-area:1/1]";

  // 조회 전: 같은 폭의 빈 자리
  if (!usage) {
    return <span aria-hidden="true" className={wrap}>{slot(null)}</span>;
  }

  // Business/Admin: 무제한 표시
  if (usage.unlimited) {
    return (
      <Link href="/mypage" className={wrap} title="무제한 검색">
        {slot(
          <span className={cx(BADGE_BOX, cell, "border-line text-fg-2 group-hover:border-line-hover group-hover:text-fg")}>
            무제한
          </span>,
        )}
      </Link>
    );
  }

  const remaining = Math.max(0, usage.limit - usage.used);
  const isOut = remaining === 0;
  const isLow = remaining <= LOW_REMAINING;
  const label = isOut ? "한도 초과 · 업그레이드" : remaining === 1 ? "검색 1회 남음" : `${remaining}회 남음`;

  return (
    <Link
      href="/pricing"
      className={wrap}
      title={isOut ? "한도 초과 · 업그레이드" : `${usage.limit}회 중 ${usage.used}회 사용`}
    >
      {slot(
        <span
          aria-hidden="true"
          className={cx(
            BADGE_BOX,
            cell,
            isOut
              ? "border-negative/55 font-semibold text-negative"
              : isLow
              ? "border-caution/55 text-caution"
              : "border-line text-fg-2 group-hover:border-line-hover group-hover:text-fg",
          )}
        >
          {label}
        </span>,
      )}
      <span className="sr-only">{isOut ? "영상 검색 한도 초과, 요금제 보기" : `영상 검색 ${remaining}회 남음`}</span>
    </Link>
  );
}
