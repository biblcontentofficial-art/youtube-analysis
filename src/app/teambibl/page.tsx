import Link from "next/link";
import TrackVisit from "@/app/_components/TrackVisit";
import { BottomCTABar } from "@/components/ui/bottom-cta-bar";
import { buttonClass } from "@/components/ui/button";
import { ReserveButton, ReserveDialog } from "./_components/Reserve";
import ConsultDetail from "./_components/ConsultDetail";

/**
 * 팀비블 1:1 유튜브 컨설팅 상세 페이지 (2026-12-01 리뉴얼)
 * - 본문은 소유자가 피드백 페이지에서 확정한 시안(docs/consult-detail/consult-full.html)을 옮긴 ConsultDetail
 *   (실제 수익 데이터·스튜디오 캡처·후기 캡처·모션). 예전 상세 이미지 7장(public/studio/consulting/1~7.png)은 남겨 둔다.
 * - 4기 마감(소유자 2026-10-21): 신청 버튼은 모두 "5기 사전예약하기" → 같은 페이지 설문 팝업(_components/Reserve.tsx).
 *   Latpeed 결제 주소는 아래 주석(APPLY_URL)에 남겨 둔다.
 */

// 5기 결제를 다시 열 때 쓴다(지금은 사전예약):
// const APPLY_URL = "https://www.latpeed.com/memberships/6969983ba5c296323a6eb78c/pay/eLjQa";

export default function TeamBiblConsultingPage() {
  return (
    <main className="min-h-screen bg-canvas text-fg">
      {/* 방문 기록은 페이지당 한 번 (신청 버튼마다 두면 첫 방문에 2건이 쌓인다) */}
      <TrackVisit page="consulting-class" />

      {/* 보조 헤더 (데스크톱 한 줄 메뉴 이상에서만: 그 아래는 하단 고정 바가 신청을 맡는다) */}
      <div className="sticky top-[var(--nav-h)] z-30 hidden border-b border-line bg-canvas nav:block">
        <div className="mx-auto flex h-14 max-w-wide items-center justify-between px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-1.5 text-body-sm font-medium text-fg-3 transition-colors hover:text-fg"
          >
            <span aria-hidden="true">←</span> 홈
          </Link>
          <ReserveButton className={buttonClass({ variant: "secondary", size: "sm" })}>
            5기 사전예약
          </ReserveButton>
        </div>
      </div>

      <ConsultDetail />

      {/* 하단 고정 신청 바 (데스크톱 한 줄 메뉴 미만: 모바일·태블릿). 본문 신청 버튼이 화면에 보이는 동안은 숨는다.
          카카오 상담 버튼은 globals.css 의 data-bottom-bar 규칙으로 바 위에 뜬다. */}
      <BottomCTABar hideFrom="nav" hideWhenVisible="[data-reserve]">
        <ReserveButton className={buttonClass({ size: "lg", block: true })}>
          5기 사전예약하기
        </ReserveButton>
      </BottomCTABar>
      <ReserveDialog />
    </main>
  );
}
