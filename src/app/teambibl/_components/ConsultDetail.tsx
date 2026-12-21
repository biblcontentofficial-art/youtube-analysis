"use client";

/**
 * 1:1 유튜브 컨설팅 상세 본문 (소유자 확정 2026-12-01, 시안 B 3차 · 피드백 35건 반영)
 * - 원본 시안: docs/consult-detail/consult-full.html → consultContent.ts 로 변환(CSS 는 .cd 아래로만, keyframes 는 cd- 접두)
 * - 모션(숫자 올라가기·막대·스튜디오 클릭 흐름·캡처 스크롤 등)은 시안 스크립트를 그대로 한 번 실행한다
 * - 신청 버튼(data-reserve)은 팀비블 멤버십 결제(/payment/teambibl, 월 490,000원 정기결제)로 간다(2026-12-21 사전예약 → 결제).
 *   로그인 안 했으면 미들웨어가 로그인 화면으로 보냈다가 결제 화면으로 돌려보낸다.
 * - 시안(consultContent.ts)에는 아직 '5기 사전예약' 문구가 있어 아래 CHECKOUT_COPY 로 결제 문구로 바꿔 그린다.
 *   시안을 고쳐 다시 만들면 바꿀 문구가 없어 그대로 지나가고, 남은 <button data-reserve> 도 누르면 결제로 간다.
 * - 예전 링크의 #reserve(홈·요금제 카드)는 가격 카드(#apply)로 내려 준다.
 */
import { useEffect, useRef } from "react";
import { TEAMBIBL_CHECKOUT_PATH as CHECKOUT_PATH } from "@/lib/teambibl";
import { CONSULT_CSS, CONSULT_HTML, CONSULT_JS } from "./consultContent";

/** [시안 문구, 바꿀 문구]. 버튼은 결제 화면으로 가는 링크(<a>)로 바꾼다(.cd .btn 은 링크 모양도 같다) */
const CHECKOUT_COPY: Array<[string, string]> = [
  [
    '<button type="button" class="btn" data-reserve>5기 사전예약하기 →</button>',
    `<a href="${CHECKOUT_PATH}" class="btn" data-reserve>5기 신청하기 →</a>`,
  ],
  [
    '<button type="button" class="btn" data-reserve style="width:100%;justify-content:center">5기 사전예약하기 →</button>',
    `<a href="${CHECKOUT_PATH}" class="btn" data-reserve style="width:100%;justify-content:center">5기 신청하기 · 월 490,000원 →</a>`,
  ],
  [
    "5기는 2027년 1월 시작합니다. 사전예약하시면 모집이 열릴 때 먼저 안내해 드립니다.",
    "월 490,000원 정기결제 멤버십입니다. 결제하면 VOD 강의실과 유튜브 트렌드 서치·콘텐츠 스터디 전체 기능이 바로 열리고, 그 뒤 한 달마다 같은 날 자동 결제됩니다. 해지는 마이페이지에서 언제든 할 수 있습니다.",
  ],
  // 가격 카드 혜택 목록에 사이트 기능 한 줄(소유자 요청 2026-12-21: 멤버십이면 트렌드 서치·콘텐츠 스터디·강의듣기 모두)
  [
    "<li>VOD 100강 · 매월 오프라인 모임(수원)</li>",
    "<li>VOD 100강 · 매월 오프라인 모임(수원)</li><li>유튜브 트렌드 서치·콘텐츠 스터디 전체 이용</li>",
  ],
  [
    '<p class="sub" style="text-align:center">가격은 변동될 수 있습니다.</p>',
    '<p class="sub" style="text-align:center">매달 자동 결제 · 마이페이지에서 언제든 해지<br>가격은 변동될 수 있습니다.</p>',
  ],
  [
    "컨설팅은 부가세 포함 월 49만원이며, 카드 결제로만 등록할 수 있습니다.",
    "컨설팅은 부가세 포함 월 49만원이며, 카드로만 결제할 수 있습니다. 카드를 등록하면 첫 달이 바로 결제되고, 그 뒤 한 달마다 같은 날 자동 결제됩니다. 해지는 마이페이지에서 할 수 있고, 해지해도 이번 이용 기간이 끝날 때까지 이용합니다.",
  ],
];

const HTML = CHECKOUT_COPY.reduce((html, [from, to]) => html.split(from).join(to), CONSULT_HTML);

export default function ConsultDetail() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || root.dataset.ready) return;
    root.dataset.ready = "1";
    try {
      // 시안 스크립트: 문서 전체에서 id 로 요소를 찾는다(이 페이지에는 이 본문 하나뿐)
      new Function(CONSULT_JS)();
    } catch (e) {
      console.error("[consult] 모션 초기화 실패", e);
    }
    // 예전 사전예약 링크(/teambibl#reserve)로 들어오면 가격·결제 카드로
    if (window.location.hash === "#reserve") {
      document.getElementById("apply")?.scrollIntoView({ block: "start" });
    }
    // 링크로 바뀌지 않은 신청 버튼(시안을 다시 만든 경우)도 결제로
    const onClick = (e: MouseEvent) => {
      const t = (e.target as HTMLElement).closest("button[data-reserve]");
      if (t) window.location.assign(CHECKOUT_PATH);
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, []);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CONSULT_CSS }} />
      <div ref={ref} className="cd" dangerouslySetInnerHTML={{ __html: HTML }} />
    </>
  );
}
