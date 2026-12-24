/**
 * /study 비블 스터디 공통 틀 (소유자 요청 2026-12-09).
 * 탭 3개: 썸네일 스터디(/study, 로그인 회원) · 원고 스터디(/study/script, 유료 회원) · 미감 스터디(/study/aesthetic, 로그인 회원, 2026-12-24).
 * 권한은 각 페이지가 getStudyAccess 로 확인한다. 이 레이아웃은 머리와 탭만 그리고 인증을 읽지 않는다.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SectionHeader } from "@/components/ui/section-header";
import StudyTabs from "./_components/StudyTabs";

export const metadata: Metadata = {
  title: "비블 스터디",
  description: "매주 한 편, 조회수가 높았던 유튜브 영상의 썸네일과 원고 구조를 정리합니다.",
  // 회원 전용 자료라 검색엔진에 색인하지 않는다
  robots: { index: false, follow: false },
};

export default function StudyLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto max-w-wide px-6 pt-8 md:pt-12 lg:px-8">
        <SectionHeader caption="썸네일, 원고, 미감 모두 매주 한 회씩 올라옵니다" label="STUDY" />
        <h1 className="text-h3 text-fg md:text-h2">비블 스터디</h1>
        <StudyTabs />
      </div>
      {children}
    </div>
  );
}
