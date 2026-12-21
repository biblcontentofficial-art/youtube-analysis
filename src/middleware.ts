import { NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { isClosedCommunityUrl, isHiddenServicePath } from "@/lib/hiddenServices";
import { isAdminEmail } from "@/lib/adminAuth";

// www.bibllab.com → bibllab.com 리다이렉트
function handleWwwRedirect(req: NextRequest): NextResponse | null {
  const host = req.headers.get("host") ?? "";
  if (host.startsWith("www.bibllab.com")) {
    const url = req.nextUrl.clone();
    url.host = "bibllab.com";
    url.port = "";
    return NextResponse.redirect(url, 301);
  }
  return null;
}

// tmklab.com → /tmklab-site 로 rewrite
function handleTmklab(req: NextRequest): NextResponse | null {
  const host = req.headers.get("host") ?? "";
  if (host === "tmklab.com" || host === "www.tmklab.com") {
    const url = req.nextUrl.clone();
    url.pathname = "/tmklab-site";
    return NextResponse.rewrite(url);
  }
  return null;
}

const COMMUNITY_PUBLIC_HEADER = "x-community-public";
const PUBLIC_COLUMN_SLUG = "column"; // src/lib/community.ts PUBLIC_BOARD_SLUGS 와 같은 값

function markCommunityPublic(req: NextRequest) {
  req.headers.delete(COMMUNITY_PUBLIC_HEADER);
  const { pathname, searchParams } = req.nextUrl;
  const isPublic =
    (pathname === "/community" && searchParams.get("cat") === PUBLIC_COLUMN_SLUG) ||
    pathname === `/community/${PUBLIC_COLUMN_SLUG}` ||
    pathname.startsWith(`/community/${PUBLIC_COLUMN_SLUG}/`);
  if (isPublic) req.headers.set(COMMUNITY_PUBLIC_HEADER, "1");
}

// 인증이 필요한 경로
const protectedPaths = [
  "/mypage",
  "/admin",
  "/saved",
  "/api/cancel-subscription",
  "/api/delete-account",
  "/api/checkout",
  "/api/saved-videos",
  "/api/search-history",
  "/api/studio/enroll",
  "/payment",
  "/classroom", // 강의실(팀비블 VOD). 열람 권한은 페이지가 courseAccess 로 따로 확인
];

function isProtectedRoute(pathname: string): boolean {
  return protectedPaths.some((p) => pathname.startsWith(p));
}

/** 미들웨어에서 쿠키 세션으로 로그인 사용자 조회(보호 경로·숨긴 페이지에서만 부른다) */
async function getMiddlewareUser(req: NextRequest) {
  const { createServerClient } = await import("@supabase/ssr");
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return req.cookies.getAll();
        },
        setAll() {},
      },
    }
  );
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

export default async function middleware(req: NextRequest) {
  // 🚨 점검 모드: Vercel 환경변수 MAINTENANCE_MODE=true 설정 시 활성화
  if (process.env.MAINTENANCE_MODE === "true") {
    const { pathname } = req.nextUrl;
    // 점검 페이지 자체와 정적 파일은 통과
    if (pathname !== "/maintenance" && !pathname.startsWith("/_next") && !pathname.startsWith("/api/cron")) {
      const url = req.nextUrl.clone();
      url.pathname = "/maintenance";
      return NextResponse.rewrite(url);
    }
  }

  // www → non-www 리다이렉트
  const wwwRedirect = handleWwwRedirect(req);
  if (wwwRedirect) return wwwRedirect;

  // tmklab 도메인 rewrite
  const tmklabResponse = handleTmklab(req);
  if (tmklabResponse) return tmklabResponse;

  // 자료 다운로드만 남긴 커뮤니티(2026-12-12): 닫은 게시판·랭킹·소개 주소는 자료 목록으로
  if (isClosedCommunityUrl(req.nextUrl.pathname, req.nextUrl.searchParams.get("cat"))) {
    const url = req.nextUrl.clone();
    url.pathname = "/community";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // 커뮤니티 공개 게시판(비블 bibl 칼럼) 표시: 레이아웃 게이트가 이 헤더로 비회원 통과 여부를 정한다.
  // 바깥에서 보낸 같은 이름 헤더는 먼저 지운다(위조 방지). 목록 /community?cat=column · 글 /community/column/{id}
  markCommunityPublic(req);

  // Supabase 세션 갱신 (모든 요청)
  const response = await updateSession(req);

  // 숨긴 서비스 페이지(채널 대행·브랜드 인큐베이팅, src/lib/hiddenServices.ts): 관리자 외에는 404 화면.
  // 페이지 파일은 남겨 두고 다시 켜면 그대로 돌아온다(소유자 요청 2026-12-01)
  if (isHiddenServicePath(req.nextUrl.pathname)) {
    const user = await getMiddlewareUser(req);
    if (!user?.email || !isAdminEmail(user.email)) {
      const url = req.nextUrl.clone();
      url.pathname = "/__hidden-service"; // 없는 경로 → not-found 화면 + 404 상태
      url.search = "";
      return NextResponse.rewrite(url);
    }
  }

  // 보호된 라우트 체크 — API는 라우트 핸들러에서 자체 체크
  if (isProtectedRoute(req.nextUrl.pathname) && !req.nextUrl.pathname.startsWith("/api/")) {
    const user = await getMiddlewareUser(req);
    if (!user) {
      // 로그인 뒤 원래 주소로 돌아오게 redirect_url 에 경로를 담는다(로그인 화면·auth/callback 이 같은 사이트 경로만 받는다)
      const url = req.nextUrl.clone();
      url.pathname = "/sign-in";
      url.search = "";
      url.searchParams.set("redirect_url", `${req.nextUrl.pathname}${req.nextUrl.search}`);
      return NextResponse.redirect(url);
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|woff2?|ttf|txt|xml|html)).*)",
    "/(api|trpc)(.*)",
  ],
};
