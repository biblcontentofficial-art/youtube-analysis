"use client";

/** 스터디 탭(밑줄 탭, DESIGN 6.3). 원고 스터디에는 잠금 태그 한 가지 모양(6.12 Pro 태그) "멤버십"을 붙인다(2026-12-09 소유자 요청, 유료 → 멤버십) */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { TAB, TAB_BAR, TAB_LIST } from "@/components/ui/tabs";

export default function StudyTabs() {
  const pathname = usePathname() ?? "/study";
  const script = pathname === "/study/script" || pathname.startsWith("/study/script/");
  return (
    <nav aria-label="스터디 메뉴" className={`${TAB_BAR} mt-6`}>
      <div className={TAB_LIST}>
        <Link href="/study" aria-current={script ? undefined : "page"} className={TAB}>
          썸네일 스터디
        </Link>
        <Link
          href="/study/script"
          aria-current={script ? "page" : undefined}
          className={`${TAB} inline-flex items-center gap-1.5`}
        >
          원고 스터디
          <span className="inline-flex items-center rounded border border-line-strong px-1 text-micro leading-[18px] text-fg-3">
            멤버십
          </span>
        </Link>
      </div>
    </nav>
  );
}
