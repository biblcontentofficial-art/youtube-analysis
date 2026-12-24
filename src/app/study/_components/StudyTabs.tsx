"use client";

/**
 * 스터디 탭(밑줄 탭, DESIGN 6.3). 잠긴 탭에는 잠금 태그 한 가지 모양(6.12 Pro 태그)을 붙인다.
 * 원고 스터디 = "멤버십"(2026-12-09 소유자 요청, 유료 → 멤버십).
 * 순서는 썸네일 · 미감 · 원고(2026-12-24 소유자 요청 '원고와 미감 위치 바꾸기').
 * 휴대폰에서는 탭 셋이 한 줄에 들어가게 태그를 빼고 좌우 여백을 줄인다
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TAB, TAB_BAR, TAB_LIST } from "@/components/ui/tabs";
import type { StudyKind } from "@/lib/studyNew";
import StudyNewBadge from "./StudyNewBadge";

const TABS: { kind: StudyKind; href: string; label: string; tag?: string }[] = [
  { kind: "thumb", href: "/study", label: "썸네일 스터디" },
  { kind: "aesthetic", href: "/study/aesthetic", label: "미감 스터디" },
  { kind: "script", href: "/study/script", label: "원고 스터디", tag: "멤버십" },
];

export default function StudyTabs() {
  const pathname = usePathname() ?? "/study";
  const current = TABS.slice(1).find((t) => pathname === t.href || pathname.startsWith(`${t.href}/`)) ?? TABS[0];
  return (
    <nav aria-label="스터디 메뉴" className={`${TAB_BAR} mt-6`}>
      <div className={TAB_LIST}>
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t === current ? "page" : undefined} className={`${TAB} inline-flex items-center gap-1.5 max-sm:px-2`}>
            {t.label}
            {t.tag ? (
              <span className="hidden items-center rounded border border-line-strong px-1 text-micro leading-[18px] text-fg-3 sm:inline-flex">{t.tag}</span>
            ) : null}
            <StudyNewBadge kind={t.kind} />
          </Link>
        ))}
      </div>
    </nav>
  );
}
