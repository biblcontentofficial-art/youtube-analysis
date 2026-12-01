/**
 * 숨긴 서비스 페이지 (소유자 요청 2026-12-01: "유튜브 채널 대행, 브랜드 인큐베이팅 페이지 접근 못하게,
 * 일반 사람들에게는 안 보이게. 나중에 다시 살릴 수도 있으니 삭제는 아니고")
 *
 * - 페이지 파일은 그대로 두고, 메뉴·푸터·홈 카드·사이트맵에서 빼고, 주소로 들어오면 404 를 보여 준다(middleware).
 * - 관리자(ADMIN_EMAILS) 로그인 상태에서는 그대로 열린다(확인용).
 * - 다시 살리려면 아래 값을 false 로 바꾸면 된다. 메뉴·푸터·홈 카드·사이트맵·접근 차단이 함께 돌아온다.
 */
export const HIDDEN_SERVICES = {
  /** 유튜브 채널 대행: /studio, /studio/consulting(대행 상담 신청), /tmkstudio(→ /studio) */
  agency: true,
  /** 브랜드 인큐베이팅: /incubating, /community/incubating(→ /incubating) */
  incubating: true,
} as const;

/** 대행 상담 신청 대신 보낼 곳(1:1 컨설팅) */
export const AGENCY_FALLBACK_HREF = "/studio/class/consulting";

/** 이 경로가 숨긴 서비스 페이지인지. /studio/class·/studio/classroom 같은 다른 /studio 하위 경로는 해당하지 않는다 */
export function isHiddenServicePath(pathname: string): boolean {
  const p = pathname.replace(/\/+$/, "") || "/";
  if (HIDDEN_SERVICES.agency) {
    if (p === "/studio" || p === "/tmkstudio" || p === "/studio/consulting" || p.startsWith("/studio/consulting/")) return true;
  }
  if (HIDDEN_SERVICES.incubating) {
    if (p === "/incubating" || p.startsWith("/incubating/") || p === "/community/incubating") return true;
  }
  return false;
}

/** 메뉴·푸터 링크 목록에서 숨긴 서비스로 가는 항목을 뺀다 */
export function withoutHiddenServices<T extends { href: string }>(items: T[]): T[] {
  return items.filter((i) => !isHiddenServicePath(i.href.split(/[?#]/)[0]));
}
