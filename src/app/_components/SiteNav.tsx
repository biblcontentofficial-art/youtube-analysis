"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Logo } from "@/components/ui/logo";
import NavUser, { useSessionUser } from "./NavUser";
import SearchUsageBadge, { needsUpgrade, useSearchUsage } from "./SearchUsageBadge";
import NavMenuSheet, { type NavSheetFooter, type NavSheetGroup } from "./NavMenuSheet";
import NavHeightObserver from "./NavHeightObserver";
import { withoutHiddenServices } from "@/lib/hiddenServices";
import type { StudyPost } from "@/lib/studyNew";
import { NewDot } from "@/app/study/_components/StudyNewBadge";
import { useLoadStudyUnseen, useStudyUnseen } from "@/app/study/_components/studyNewStore";

// '강의듣기' 안내 창은 멤버가 아닌 회원에게만 그리므로 따로 받는다(다른 방문자의 첫 화면 코드에 넣지 않는다)
const ClassroomGateDialog = dynamic(() => import("@/app/classroom/_components/ClassroomGateDialog"), { ssr: false });

/**
 * 전역 네비(DESIGN 6.2, 레이아웃 F). 루트 레이아웃의 정적 렌더를 지키려고 경로 분기·현재 위치·로그인 표시는
 * 모두 이 클라이언트 잎에서만 한다(루트 레이아웃 auth()·cookies() 금지).
 *
 * - 홈형·앱형 같은 순서(소유자 요청 2026-10-17): 유튜브 트렌드 서치 · 자료 다운로드 · 스터디(2026-12-09) │ 팀비블 1:1 유튜브 컨설팅 · 유튜브 채널 대행 · 브랜드 인큐베이팅
 * - 강의듣기(2026-12-21)는 오른쪽 프로필 앞 테두리 버튼(1280 미만은 메뉴 시트 '직접 하기')
 * - 강의듣기는 누구에게나 보인다. 팀비블 멤버가 아닌 것이 확인된 로그인 회원이 누르면 이동하지 않고 안내 창(ClassroomGateDialog)을 연다.
 *   멤버·로그아웃·아직 모름은 그대로 이동(로그인은 미들웨어, 잠김 안내는 강의실 페이지가 맡는다)
 * - 콘텐츠 스터디에 새 게시물이 올라오면 3일 동안 빨간 N(소유자 요청 2026-12-22). 새 회차를 다 본 계정에는 보이지 않는다(src/lib/studySeen.ts)
 * - 요금제는 오른쪽 끝(사용량 배지·프로필 앞)에 따로 둔다(2026-12-02). 무료로 쓰다 검색 횟수를 다 쓴 사람(한도 초과)에게만 보인다(2026-12-06)
 *   모두 흰 600(현재 위치는 accent). 오른쪽은 홈형 로그인·시작하기, 앱형 남은 횟수 배지 · 아바타
 * - 1280 미만: 56px 한 줄(로고 · 시작하기 또는 아바타 · 메뉴 버튼) + 늘 보이는 메뉴 줄(MobileQuickNav, 2026-12-09) + 전체 높이 메뉴 시트
 */

export type NavItem = {
  href: string;
  label: string;
  /** 긴 페이지는 미리 받지 않는다 */
  prefetch?: false;
  /** 이 경로에서 현재 위치로 표시할지 */
  match: (pathname: string) => boolean;
  /** 노란 그림자가 깜빡이는 강조(globals.css .nav-glow) */
  glow?: true;
  /** 메뉴 시트에서 이름 아래 작은 글씨 */
  sub?: string;
  /** 새 게시물 표시(빨간 N) */
  isNew?: boolean;
};

/** base 그 자체이거나 그 아래 경로 */
const under = (p: string, base: string) => p === base || p.startsWith(`${base}/`);

/** 앱형 네비를 쓰는 경로(DESIGN 6.2 표) */
const APP_TOOL_ROUTES = ["/search", "/channels", "/my-channel", "/saved", "/trend-search", "/threads"];
const isAppRoute = (p: string) => APP_TOOL_ROUTES.some((b) => under(p, b)) || under(p, "/mypage");

/** 로그인·가입 화면: 오른쪽 로그인·시작하기를 숨긴다 */
const isAuthRoute = (p: string) => ["/sign-in", "/sign-up", "/sso-callback"].some((b) => under(p, b));

// 채널 대행·브랜드 인큐베이팅은 숨김(2026-12-01, src/lib/hiddenServices.ts 에서 다시 켤 수 있음)
const WITH_BIBL: NavItem[] = withoutHiddenServices([
  {
    href: "/teambibl",
    label: "1:1 유튜브 컨설팅 (팀비블 5기 신청)",
    prefetch: false,
    glow: true, // 소유자 요청 2026-12-06: 노란 그림자 깜빡임
    match: (p) => under(p, "/teambibl"),
  },
  // 대행 링크는 결정 1 답 전까지 지금 값(/studio) 유지
  { href: "/studio", label: "유튜브 채널 대행", match: (p) => p === "/studio" || under(p, "/studio/consulting") },
  { href: "/incubating", label: "브랜드 인큐베이팅", match: (p) => under(p, "/incubating") },
]);

const DIY: NavItem[] = [
  { href: "/trend-search", label: "유튜브 트렌드 서치", match: (p) => APP_TOOL_ROUTES.some((b) => under(p, b)) },
  { href: "/community", label: "자료 다운로드", match: (p) => under(p, "/community") },
  // 비블 스터디(소유자 요청 2026-12-09): 썸네일 스터디(로그인 회원) · 미감 스터디(로그인 회원) · 원고 스터디(유료 회원) 탭
  { href: "/study", label: "콘텐츠 스터디", match: (p) => under(p, "/study") },
  // 강의듣기(소유자 요청 2026-12-21): 팀비블 VOD 강의실. 열람은 팀비블 멤버만(아래 useClassroomAccess · 강의실 페이지)
  { href: "/classroom/teambibl", label: "팀비블 강의실", prefetch: false, match: (p) => under(p, "/classroom") },
  { href: "/pricing", label: "요금제", match: (p) => p === "/pricing" },
];

/** 네비 링크(평소 fg-3 500, 현재 위치 accent 600). 전역 네비에는 밑줄이 없다 */
const NAV_LINK =
  "inline-flex h-9 items-center whitespace-nowrap rounded-control px-3 text-body-sm font-medium text-fg-3 transition-colors duration-150 hover:text-fg aria-[current=page]:font-semibold aria-[current=page]:text-accent";
/** 홈형 '비블과 함께'(사람 서비스) 강조: 흰 600 (지금 에메랄드 글자 대신) */
const NAV_LINK_STRONG =
  "inline-flex h-9 items-center whitespace-nowrap rounded-control px-3 text-body-sm font-semibold text-fg transition-colors duration-150 hover:text-fg-2 aria-[current=page]:text-accent";

const PRICING = DIY.find((i) => i.href === "/pricing")!;
/** 오른쪽 '팀비블 강의실' 버튼(2026-12-21 '강의듣기'에서 이름 바꿈): 흰 테두리 버튼(현재 위치면 accent) */
const CLASSROOM_BUTTON =
  "inline-flex h-9 items-center whitespace-nowrap rounded-control border border-line px-4 text-body-sm font-semibold text-fg transition-colors duration-150 hover:border-fg-3 hover:bg-surface-2 aria-[current=page]:border-accent aria-[current=page]:text-accent";
const CLASSROOM = DIY.find((i) => i.href === "/classroom/teambibl")!;

type AccessState = { userId: string; allowed: boolean };

/**
 * 로그인 회원이 강의실(팀비블 VOD)을 열 수 있는지. 로그인했을 때만, 페이지를 열 때 회원마다 한 번 읽는다(GET /api/classroom/access).
 * true 멤버 · false 멤버 아님 · null 모름(로그아웃·읽는 중·실패). 영상 정보는 받지 않는다.
 */
function useClassroomAccess(userId: string | null): boolean | null {
  const [state, setState] = useState<AccessState | null>(null);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetch("/api/classroom/access", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { allowed?: unknown; loggedIn?: unknown } | null) => {
        if (!alive || !d || typeof d.allowed !== "boolean" || d.loggedIn === false) return;
        setState({ userId, allowed: d.allowed });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId]);

  return userId && state?.userId === userId ? state.allowed : null;
}

/** 새 탭·새 창으로 여는 클릭(이때는 막지 않는다. 강의실 페이지가 같은 안내를 보여 준다) */
const opensElsewhere = (e: React.MouseEvent) => e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;

/** 스터디 탭(시트·모바일 메뉴 줄에서는 따로 보인다. 데스크톱은 '스터디' 하나 → /study 안에서 탭) */
const STUDY_THUMB: NavItem = { href: "/study", label: "썸네일 스터디", match: (p) => under(p, "/study") && !under(p, "/study/script") && !under(p, "/study/aesthetic") };
const STUDY_SCRIPT: NavItem = { href: "/study/script", label: "원고 스터디", match: (p) => under(p, "/study/script") };
/** 미감 스터디(소유자 요청 2026-12-23, 로그인 회원). 휴대폰 빠른 메뉴의 마지막 칸은 원고 대신 미감이다(2026-12-24 소유자 요청). 원고는 메뉴 시트와 스터디 탭에 있다 */
const STUDY_AESTHETIC: NavItem = { href: "/study/aesthetic", label: "미감 스터디", match: (p) => under(p, "/study/aesthetic") };
const CONSULT = WITH_BIBL.find((i) => i.href === "/teambibl")!;

/**
 * 1280 미만 상단 바 아래 늘 보이는 메뉴 다섯 칸(소유자 요청 2026-12-09: 휴대폰에서 다섯 메뉴가 다 보여야 하고,
 * 1:1 유튜브 컨설팅은 특히 잘 보여야 한다). 360px 폭에서도 다섯 칸이 한 줄에 다 들어가게 두 줄 짧은 이름을 쓴다.
 */
const MOBILE_QUICK: { item: NavItem; lines: [string, string?] }[] = [
  { item: DIY[0], lines: ["유튜브", "서치"] },
  { item: DIY[1], lines: ["자료", "다운로드"] },
  { item: CONSULT, lines: ["1:1 유튜브", "컨설팅"] },
  { item: STUDY_THUMB, lines: ["썸네일", "스터디"] },
  { item: STUDY_AESTHETIC, lines: ["미감", "스터디"] },
];

const QUICK_CELL =
  "flex h-11 flex-col items-center justify-center rounded-control px-0.5 text-center text-[13px] font-semibold leading-tight text-fg-2 transition-colors duration-150 hover:text-fg aria-[current=page]:bg-surface-2 aria-[current=page]:text-fg";
/** 컨설팅 칸: 노란 테두리 + 빛 번짐(.nav-glow) */
const QUICK_CELL_GLOW =
  "flex h-11 flex-col items-center justify-center rounded-control border border-owner-yellow/70 px-0.5 text-center text-[13px] font-bold leading-tight text-fg nav-glow";

function MobileQuickNav({ pathname, isNew }: { pathname: string; isNew: (item: NavItem) => boolean }) {
  return (
    <nav aria-label="빠른 메뉴" className="border-t border-line-soft nav:hidden">
      <ul className="mx-auto grid max-w-wide grid-cols-5 gap-1 px-2 py-1">
        {MOBILE_QUICK.map(({ item, lines }) => (
          <li key={item.href}>
            <Link
              href={item.href}
              prefetch={item.prefetch}
              aria-current={item.match(pathname) ? "page" : undefined}
              aria-label={isNew(item) ? `${item.label}, 새 게시물` : item.label}
              className={item.glow ? QUICK_CELL_GLOW : QUICK_CELL}
            >
              <span className="relative whitespace-nowrap">
                {lines[0]}
                {isNew(item) && <NewDot className="absolute -right-4 -top-1" />}
              </span>
              {lines[1] && <span className="whitespace-nowrap">{lines[1]}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const SHEET_ID = "site-menu-sheet";

/** 메뉴 항목을 눌렀을 때 먼저 부른다. e.preventDefault() 하면 이동하지 않는다 */
export type NavItemClick = (item: NavItem, e: React.MouseEvent<HTMLAnchorElement>) => void;

function NavList({
  label,
  items,
  pathname,
  strong,
  onItemClick,
}: {
  label: string;
  items: NavItem[];
  pathname: string;
  strong?: boolean;
  onItemClick?: NavItemClick;
}) {
  return (
    <ul className="flex items-center" aria-label={label}>
      {items.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            prefetch={item.prefetch}
            aria-current={item.match(pathname) ? "page" : undefined}
            onClick={onItemClick ? (e) => onItemClick(item, e) : undefined}
            className={`${strong ? NAV_LINK_STRONG : NAV_LINK}${item.glow ? " nav-glow" : ""}`}
          >
            {/* N 은 글자 오른쪽 위에 띄운다. 나중에 나타나도 메뉴가 밀리지 않는다 */}
            <span className="relative">
              {item.label}
              {item.isNew && <NewDot className="absolute -right-3.5 -top-1.5" />}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function SiteNav({ studyPosts }: { studyPosts: StudyPost[] }) {
  const pathname = usePathname() ?? "/";
  const kind: "home" | "app" = isAppRoute(pathname) ? "app" : "home";
  const authPage = isAuthRoute(pathname);
  const { user, loaded } = useSessionUser();
  const usage = useSearchUsage(!!user);
  // '요금제' 는 무료로 쓰다 검색 횟수를 다 쓴 사람에게만 보인다(소유자 요청 2026-12-06)
  const showPricing = !!user && needsUpgrade(usage);

  // 새 게시물 표시: 데스크톱 '콘텐츠 스터디'는 탭 가운데 하나라도, 휴대폰·메뉴 시트는 탭마다
  useLoadStudyUnseen(studyPosts, user?.id ?? null, loaded);
  const unseen = useStudyUnseen();
  const isNew = (item: NavItem) =>
    item === STUDY_THUMB ? unseen.thumb.length > 0
    : item === STUDY_SCRIPT ? unseen.script.length > 0
    : item === STUDY_AESTHETIC ? unseen.aesthetic.length > 0
    : item.href === "/study" && unseen.thumb.length + unseen.script.length + unseen.aesthetic.length > 0;
  const withNew = (item: NavItem): NavItem => (isNew(item) ? { ...item, isNew: true } : item);

  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // 강의듣기: 멤버가 아닌 것이 확인된 로그인 회원이 누르면 이동하지 않고 안내 창(소유자 요청 2026-12-21)
  const classroomAllowed = useClassroomAccess(user?.id ?? null);
  const [gateOpen, setGateOpen] = useState(false);
  const closeGate = useCallback(() => setGateOpen(false), []);
  const onItemClick = useCallback<NavItemClick>(
    (item, e) => {
      if (item.href !== CLASSROOM.href || classroomAllowed !== false || opensElsewhere(e)) return;
      e.preventDefault();
      // 창을 닫으면 누른 메뉴로 포커스가 돌아오게 먼저 옮겨 둔다(Safari 는 클릭으로 링크에 포커스를 주지 않는다).
      // 메뉴 시트에서 누른 경우는 시트가 닫히며 메뉴 버튼으로 옮긴다(NavMenuSheet)
      e.currentTarget.focus({ preventScroll: true });
      setGateOpen(true);
    },
    [classroomAllowed],
  );

  const closeSheet = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) menuButtonRef.current?.focus();
  }, []);

  // 경로가 바뀌면 시트·안내 창을 닫는다
  useEffect(() => {
    setOpen(false);
    setGateOpen(false);
  }, [pathname]);

  // 시트(1280 미만): 컨설팅을 맨 위에 강조, 스터디는 탭마다 따로(소유자 요청 2026-12-09)
  const groups: NavSheetGroup[] = [
    {
      title: "비블과 함께",
      items: WITH_BIBL.map((i) => (i === CONSULT ? { ...i, label: "1:1 유튜브 컨설팅", sub: "팀비블 5기 신청" } : i)),
    },
    {
      title: "직접 하기",
      items: [DIY[0], DIY[1], withNew(STUDY_THUMB), withNew(STUDY_AESTHETIC), withNew(STUDY_SCRIPT), CLASSROOM, ...(showPricing ? [PRICING] : [])],
    },
  ];

  const sheetFooter: NavSheetFooter =
    kind === "app" || authPage || !loaded ? "none" : user ? "home-member" : "home-guest";

  // '본문으로 건너뛰기': 해시 이동만으로는 포커스가 옮겨지지 않는 브라우저가 있어 직접 옮긴다
  const skipToContent = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById("content");
    if (!target) return;
    e.preventDefault();
    target.focus();
    target.scrollIntoView();
  };

  return (
    <>
      <a
        href="#content"
        onClick={skipToContent}
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-control focus:bg-accent focus:px-4 focus:py-2 focus:text-body-sm focus:font-semibold focus:text-accent-ink"
      >
        본문으로 건너뛰기
      </a>
      <header id="site-header" className="sticky top-0 z-50 border-b border-line bg-canvas">
        <div className="mx-auto flex h-14 max-w-wide items-center gap-6 px-6 lg:px-8 nav:h-16">
          <Link href="/" aria-label="bibl lab 홈" className="inline-flex h-11 shrink-0 items-center rounded-md">
            <Logo variant="header" />
          </Link>

          <nav aria-label="주 메뉴" className="hidden min-w-0 flex-1 items-center nav:flex">
            <NavList
              label="직접 하기"
              items={DIY.filter((i) => i.href !== "/pricing" && i !== CLASSROOM).map(withNew)}
              pathname={pathname}
              strong
              onItemClick={onItemClick}
            />
            <span aria-hidden="true" className="mx-3 h-4 w-px bg-line" />
            <NavList label="비블과 함께" items={WITH_BIBL} pathname={pathname} strong />
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {/* 팀비블 강의실: 오른쪽 프로필 앞 테두리 버튼(소유자 요청 2026-12-21 '강의 버튼은 이쯤에'). 1280 미만은 전체 메뉴 시트에 */}
            <span className="mr-1.5 hidden nav:inline-flex">
              <Link
                href={CLASSROOM.href}
                prefetch={false}
                aria-current={CLASSROOM.match(pathname) ? "page" : undefined}
                onClick={(e) => onItemClick(CLASSROOM, e)}
                className={CLASSROOM_BUTTON}
              >
                {CLASSROOM.label}
              </Link>
            </span>
            {/* 요금제: 메뉴 맨 오른쪽(2026-12-02), 검색 횟수를 다 쓴 사람에게만(2026-12-06). 1280 미만은 전체 메뉴 시트에 */}
            {showPricing && (
              <span className="hidden nav:inline-flex">
                <Link
                  href={PRICING.href}
                  aria-current={PRICING.match(pathname) ? "page" : undefined}
                  className={NAV_LINK_STRONG}
                >
                  {PRICING.label}
                </Link>
              </span>
            )}
            {user && <SearchUsageBadge usage={usage} />}
            <NavUser user={user} loaded={loaded} hideAuthLinks={authPage} />
            <button
              ref={menuButtonRef}
              type="button"
              aria-label={open ? "메뉴 닫기" : "전체 메뉴"}
              aria-expanded={open}
              aria-controls={SHEET_ID}
              onClick={() => setOpen((v) => !v)}
              className="-mr-2 flex size-11 items-center justify-center rounded-control text-fg transition-colors duration-150 hover:bg-surface-2 nav:hidden"
            >
              {open ? (
                <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              ) : (
                <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
            </button>
          </div>
        </div>

        <MobileQuickNav pathname={pathname} isNew={isNew} />

        <NavMenuSheet
          id={SHEET_ID}
          open={open}
          onClose={closeSheet}
          triggerRef={menuButtonRef}
          groups={groups}
          pathname={pathname}
          footer={sheetFooter}
          kakaoRow={kind === "app"}
          onItemClick={onItemClick}
        />
      </header>
      <NavHeightObserver targetId="site-header" />
      {classroomAllowed === false && (
        <ClassroomGateDialog open={gateOpen} onClose={closeGate} email={user?.email ?? null} />
      )}
    </>
  );
}
