/**
 * /classroom 강의실(팀비블 VOD, 2026-12-21). 로그인은 middleware 가, 열람 권한은 각 페이지가 courseAccess 로 확인한다.
 */
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "강의실",
  // 회원 전용이라 검색엔진에 색인하지 않는다
  robots: { index: false, follow: false },
};

export default function ClassroomLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-screen bg-canvas text-fg">{children}</div>;
}
