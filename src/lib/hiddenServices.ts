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
export const AGENCY_FALLBACK_HREF = "/teambibl";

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

/**
 * 커뮤니티를 '자료 다운로드' 화면으로만 쓴다(소유자 요청 2026-12-12: 게시판 메뉴를 모두 없애고 자료만 내려받게).
 * - /community 는 자료 게시판(DOWNLOAD_BOARD_SLUG) 목록 하나. 탭(커뮤니티·랭킹·소개)·게시판 메뉴·댓글·좋아요를 그리지 않는다.
 * - 다른 게시판·랭킹·소개 주소는 /community 로 보낸다(글은 DB 에 그대로). 비블 bibl 칼럼(column)은 검색에 걸린 공개 글이라
 *   메뉴에서만 빼고 주소는 그대로 연다.
 * - 다시 커뮤니티로 되돌리려면 false 로 바꾸고, 메뉴 이름(SiteNav·푸터·홈 카드·menuTraffic)을 함께 되돌린다.
 */
export const COMMUNITY_DOWNLOADS_ONLY: boolean = true;
export const DOWNLOAD_BOARD_SLUG = "resource";
const COMMUNITY_OPEN_SEGMENTS: readonly string[] = [DOWNLOAD_BOARD_SLUG, "column", "write", "admin", "incubating"];

/** 자료 다운로드 화면에서 여는 게시판인지(자료 게시판 + 공개 칼럼) */
export function isOpenCommunityBoard(slug: string | null | undefined): boolean {
  return !COMMUNITY_DOWNLOADS_ONLY || slug === DOWNLOAD_BOARD_SLUG || slug === "column";
}

/** 닫은 커뮤니티 주소(다른 게시판·랭킹·소개)인지. middleware 가 /community 로 보낸다 */
export function isClosedCommunityUrl(pathname: string, cat: string | null): boolean {
  if (!COMMUNITY_DOWNLOADS_ONLY) return false;
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "community") return false;
  if (parts.length === 1) return cat !== null && cat !== "column";
  if (parts.length === 2 && parts[1] === DOWNLOAD_BOARD_SLUG) return true;
  return !COMMUNITY_OPEN_SEGMENTS.includes(parts[1]);
}
