import Link from "next/link";
import TrackVisit from "@/app/_components/TrackVisit";
import { BottomCTABar } from "@/components/ui/bottom-cta-bar";
import { buttonClass } from "@/components/ui/button";
import { TEAMBIBL_CHECKOUT_PATH } from "@/lib/teambibl";
import ConsultDetail from "./_components/ConsultDetail";

/**
 * 팀비블 1:1 유튜브 컨설팅 상세 페이지 (2026-12-01 리뉴얼)
 * - 본문은 소유자가 피드백 페이지에서 확정한 시안(docs/consult-detail/consult-full.html)을 옮긴 ConsultDetail
 *   (실제 수익 데이터·스튜디오 캡처·후기 캡처·모션). 예전 상세 이미지 7장(public/studio/consulting/1~7.png)은 남겨 둔다.
 * - 2026-12-21 소유자: 팀비블은 월 490,000원 정기결제 멤버십. 신청 버튼은 모두 결제 화면(/payment/teambibl)으로 간다.
 *   로그인 안 했으면 로그인 뒤 결제 화면으로 돌아온다(미들웨어 redirect_url).
 *   5기 사전예약 팝업(_components/Reserve.tsx)과 Latpeed 결제 주소는 쓰지 않지만 되돌릴 때를 위해 남겨 둔다.
 */

// 예전 결제(Latpeed). 지금은 bibllab 정기결제(/payment/teambibl)를 쓴다:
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
          <Link href={TEAMBIBL_CHECKOUT_PATH} prefetch={false} className={buttonClass({ variant: "secondary", size: "sm" })}>
            월 490,000원 · 시작하기
          </Link>
        </div>
      </div>

      <ConsultDetail />

      {/* 하단 고정 신청 바 (데스크톱 한 줄 메뉴 미만: 모바일·태블릿). 본문 신청 버튼이 화면에 보이는 동안은 숨는다.
          카카오 상담 버튼은 globals.css 의 data-bottom-bar 규칙으로 바 위에 뜬다. */}
      <BottomCTABar hideFrom="nav" hideWhenVisible="[data-reserve]">
        <Link href={TEAMBIBL_CHECKOUT_PATH} prefetch={false} className={buttonClass({ size: "lg", block: true })}>
          팀비블 시작하기 · 월 490,000원
        </Link>
      </BottomCTABar>
    </main>
  );
}
