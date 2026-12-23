/**
 * 팀비블 결제 화면의 토스페이먼츠 톤 부품(클래스 문자열). 결제 카드·상태 카드·완료 화면이 같이 쓴다(서버·클라이언트 공용).
 * 사이트 헤더·바닥글(검정)은 그대로 두고, 결제 화면 바탕은 토스 회색(#F2F4F6), 그 위에 흰 카드 + 파란 버튼(소유자 요청 2026-12-21 '흰색 테마로').
 * 색은 globals.css 의 --color-toss-* (외부 브랜드 토큰, 이 화면에만). .toss-ui 가 포커스 링을 파랑으로 바꾼다.
 * 상점은 bibl lab 이고 토스페이먼츠는 결제 대행이다. 토스가 운영하는 화면처럼 보이지 않게 맨 위에 bibl lab 을 둔다.
 */

export const MERCHANT_NAME = "bibl lab";
/** 판매자(사이트 아래 사업자 정보와 같은 이름). 결제 카드 맨 아래 '판매자 세모골프(bibl lab)' */
export const SELLER_NAME = "세모골프";
export const KAKAO_CHAT_URL = "https://pf.kakao.com/_beBNn/chat";

/** 흰 카드 한 장. 안의 구역은 TOSS_BAND(회색 띠)로 나눈다 */
export const TOSS_PANEL = "toss-ui overflow-hidden rounded-[20px] bg-toss-white text-toss-ink";
export const TOSS_SECTION = "px-5 py-6 sm:px-7 sm:py-7";
export const TOSS_BAND = "h-2.5 bg-toss-bg";
export const TOSS_H2 = "text-[17px] font-bold leading-snug tracking-[-0.01em] text-toss-ink";

/** 맨 위 상점 줄: 왼쪽 bibl lab, 오른쪽 작은 꼬리표 */
export const TOSS_MERCHANT = "text-ui font-extrabold tracking-[-0.01em] text-toss-ink";
export const TOSS_TAG = "inline-flex shrink-0 items-center rounded-md bg-toss-blue-soft px-2 py-0.5 text-caption font-semibold text-toss-blue-active";

/** 화면 아래 꽉 찬 파란 버튼과 회색 보조 버튼(높이 56) */
export const TOSS_BTN =
  "inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-toss-blue px-5 text-[17px] font-semibold text-toss-white transition-colors duration-150 hover:bg-toss-blue-hover active:bg-toss-blue-active";
export const TOSS_BTN_2 =
  "inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-toss-bg px-5 text-[17px] font-semibold text-toss-ink-2 transition-colors duration-150 hover:bg-toss-line";

/** 카카오톡으로 가는 버튼(단톡방 입장). 노란 면은 카카오 버튼에만 쓴다(DESIGN.md 브랜드 예외) */
export const TOSS_BTN_KAKAO =
  "inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-kakao px-5 text-[17px] font-semibold text-kakao-ink transition-colors duration-150 hover:bg-kakao-hover";

export const TOSS_LINK = "font-medium text-toss-blue-active underline underline-offset-2 hover:text-toss-blue";

/** 안내 상자: 오류(빨강 글자) · 알림(회색) */
export const TOSS_ALERT_ERROR = "flex items-start gap-2.5 rounded-xl bg-toss-red-soft px-4 py-3 text-body-sm text-toss-red";
export const TOSS_ALERT_INFO = "flex items-start gap-2.5 rounded-xl bg-toss-fill px-4 py-3 text-body-sm text-toss-ink-2";

/** 입력(포트원 카드 결제의 이름·휴대폰) */
export const TOSS_INPUT =
  "h-12 w-full rounded-xl border border-toss-line bg-toss-fill px-4 text-ui text-toss-ink transition-colors placeholder:text-toss-ink-4 hover:border-toss-line-strong focus:border-toss-blue";
