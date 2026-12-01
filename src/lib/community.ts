/**
 * 비블 커뮤니티 공용 타입 · 상수 · 권한 헬퍼
 * (DB 접근은 서버에서 getSupabase() 서비스 롤로만 수행한다)
 */
import { isAdmin, canEditInsights } from "@/lib/adminAuth";
import { HIDDEN_SERVICES } from "@/lib/hiddenServices";

// ── 타입 ────────────────────────────────────────────────────────
export type ReadRole = "all" | "member";
/**
 * 게시판 쓰기 권한
 * all = 새싹부터(전원) · member = 브론즈부터
 * teambibl = 팀비블 수강생(등급과 별개) · staff = 운영자만
 */
export type WriteRole = "all" | "member" | "teambibl" | "staff";

export interface Board {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  group_name: string;
  sort_order: number;
  read_role: ReadRole;
  write_role: WriteRole;
  allow_files: boolean;
  is_active: boolean;
}

export interface CommunityPost {
  id: string;
  board_id: string;
  author_id: string | null;
  author_name: string;
  title: string;
  content: string;
  is_notice: boolean;
  status: "published" | "deleted";
  view_count: number;
  like_count: number;
  comment_count: number;
  created_at: string;
  updated_at: string;
}

export interface CommunityComment {
  id: string;
  post_id: string;
  parent_id: string | null;
  author_id: string | null;
  author_name: string;
  content: string;
  status: "published" | "deleted";
  created_at: string;
}

export interface Attachment {
  id: string;
  post_id: string;
  file_name: string;
  file_size: number;
  mime_type: string | null;
  storage_path: string;
  download_count: number;
  created_at: string;
}

/** 목록에서 쓰는 게시글 요약 (게시판 이름 조인 포함) */
export interface PostSummary extends CommunityPost {
  board?: { slug: string; name: string } | null;
}

// ── 상수 ────────────────────────────────────────────────────────
export const PAGE_SIZE = 20;
export const STORAGE_BUCKET = "community-files";
export const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50MB
export const MAX_TITLE_LEN = 120;
export const MAX_CONTENT_LEN = 20000;
export const MAX_COMMENT_LEN = 2000;

/**
 * 자료실 첨부 허용 확장자 (실행 파일 계열은 제외)
 * svg 제외: 비공개 버킷 서명 URL이 인라인 렌더될 때 저장형 XSS가 되기 때문.
 */
export const ALLOWED_FILE_EXT: string[] = [
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "hwp", "hwpx",
  "txt", "csv", "md",
  "zip", "7z",
  "png", "jpg", "jpeg", "gif", "webp",
  "mp4", "mov", "webm", "mp3", "wav",
  "psd", "ai", "sketch", "fig",
];

/**
 * 확장자 → MIME 매핑.
 * 클라이언트가 보낸 MIME은 신뢰하지 않고, 확장자에서 서버가 다시 결정한다.
 * 목록에 없는 확장자(psd·ai·sketch·fig 등 바이너리 원본)는 application/octet-stream 으로 떨어진다.
 */
/** 글 안에서 바로 보여 주는 매체 확장자 (svg 는 스크립트를 품을 수 있어 제외) */
export const IMAGE_EXT: string[] = ["png", "jpg", "jpeg", "gif", "webp"];
export const VIDEO_EXT: string[] = ["mp4", "mov", "webm"];

export type MediaKind = "image" | "video" | "file";

/** 파일명의 확장자 (소문자, 점 제외). 없으면 빈 문자열 */
export function fileExtOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i + 1).toLowerCase();
}

/** 파일명으로 표시 방식을 정한다 — 사진·영상은 글에서 바로 보이고, 나머지는 다운로드 목록 */
export function mediaKind(name: string): MediaKind {
  const ext = fileExtOf(name);
  if (IMAGE_EXT.includes(ext)) return "image";
  if (VIDEO_EXT.includes(ext)) return "video";
  return "file";
}

export const EXT_MIME: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  hwp: "application/x-hwp",
  hwpx: "application/hwp+zip",
  txt: "text/plain",
  csv: "text/csv",
  md: "text/plain",
  zip: "application/zip",
  "7z": "application/x-7z-compressed",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mp3: "audio/mpeg",
  wav: "audio/wav",
};

/** 확장자로 안전한 MIME을 결정한다 (미등록 확장자는 다운로드 전용 타입) */
export function safeMimeForExt(ext: string): string {
  const key = (ext || "").trim().toLowerCase().replace(/^\./, "");
  return EXT_MIME[key] ?? "application/octet-stream";
}

/**
 * 게시판 slug로 쓸 수 없는 값.
 * /community/[board] 보다 정적 세그먼트가 우선하므로, 이 slug로 게시판을 만들면
 * 해당 게시판에 영원히 접근할 수 없다.
 */
export const RESERVED_BOARD_SLUGS: string[] = [
  "write", "admin", "new", "api", "sign", "confirm", "view", "all", "popular",
  "ranking", "about", "incubating",
];

/**
 * 게시판 메뉴를 피드 대신 특정 페이지로 직행시키는 오버라이드.
 * (사이드바·모바일 칩에서 사용 — 게시판 자체는 유지되고 글도 전체글보기에 남는다)
 */
export const BOARD_LINK_OVERRIDES: Record<string, string> = {
  // 채널 대행 페이지를 숨긴 동안은 게시판 피드 그대로 연다(src/lib/hiddenServices.ts)
  ...(HIDDEN_SERVICES.agency ? {} : { agency: "/studio" }),
  consult: "/studio/class/consulting",
};

/**
 * 검색어 정제.
 * PostgREST or() 파서가 깨지지 않도록 % , ( ) * " \ 를 제거하고 trim 후 50자로 자른다.
 */
export function sanitizeSearch(q: string): string {
  if (!q) return "";
  return q.replace(/[%,()*"\\]/g, "").trim().slice(0, 50).trim();
}

// ── 포인트 · 레벨 (Skool 방식: 내 글이 좋아요를 받으면 1점) ──────
/** 레벨별 필요 누적 점수 (LV.1 = 0점 시작, 최대 LV.8) */
export const LEVEL_THRESHOLDS = [0, 5, 20, 65, 155, 515, 2015, 8015];

/** 누적 점수 → 레벨 (1~8) */
export function levelForPoints(points: number): number {
  let lv = 1;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i++) {
    if (points >= LEVEL_THRESHOLDS[i]) lv = i + 1;
  }
  return lv;
}

/** 다음 레벨까지 남은 점수 (최고 레벨이면 null) */
export function pointsToNextLevel(points: number): number | null {
  const lv = levelForPoints(points);
  if (lv >= LEVEL_THRESHOLDS.length) return null;
  return LEVEL_THRESHOLDS[lv] - points;
}

/** 랭킹 한 줄 */
export interface MemberRank {
  author_id: string;
  author_name: string;
  points: number;
}

// ── 회원 등급 (활동 5단계 + 운영자) ─────────────────────────────
/**
 * 1 새싹 · 2 브론즈 · 3 실버 · 4 골드 · 5 다이아 = 활동 점수로 자동 승급
 * 6 운영자 = 비블 팀 (canModerateCommunity 로 판정, 저장하지 않는다)
 * 팀비블(수강생)은 등급과 별개인 멤버십 플래그다.
 */
export type MemberGrade = 1 | 2 | 3 | 4 | 5 | 6;

export const GRADE_NAMES: Record<MemberGrade, string> = {
  1: "새싹",
  2: "브론즈",
  3: "실버",
  4: "골드",
  5: "다이아",
  6: "운영자",
};

/** 아바타에 붙는 등급 배지 */
export const GRADE_EMOJI: Record<MemberGrade, string> = {
  1: "🌱",
  2: "🥉",
  3: "🥈",
  4: "🥇",
  5: "💎",
  6: "👑",
};

/** 승급에 필요한 누적 활동 점수 */
export const GRADE_THRESHOLDS: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 0,
  2: 30,
  3: 150,
  4: 500,
  5: 1500,
};

/**
 * 활동 점수 규칙.
 * 도배로는 천장이 있고(일일 상한), 좋아요를 받을수록 빨라지도록 설계했다.
 */
export const POINT_RULES = {
  post: 5,             // 글 1편
  postDailyCap: 3,     // 하루 3편까지 인정
  comment: 1,          // 댓글 1개
  commentDailyCap: 5,  // 하루 5개까지 인정
  likeReceived: 3,     // 내 글이 받은 좋아요 (상한 없음)
  visitDay: 1,         // 출석 1일
  streakBonus: 10,     // 7일 연속 출석마다
  streakDays: 7,
} as const;

/** 누적 점수 → 활동 등급 (1~5) */
export function gradeForPoints(points: number): MemberGrade {
  const p = Number.isFinite(points) ? points : 0;
  if (p >= GRADE_THRESHOLDS[5]) return 5;
  if (p >= GRADE_THRESHOLDS[4]) return 4;
  if (p >= GRADE_THRESHOLDS[3]) return 3;
  if (p >= GRADE_THRESHOLDS[2]) return 2;
  return 1;
}

/** 다음 등급까지 남은 점수 (최고 등급이면 null) */
export function pointsToNextGrade(points: number): { next: MemberGrade; remain: number } | null {
  const g = gradeForPoints(points);
  if (g >= 5) return null;
  const next = (g + 1) as 2 | 3 | 4 | 5;
  return { next, remain: Math.max(0, GRADE_THRESHOLDS[next] - points) };
}

/** 회원의 커뮤니티 신분 (활동 등급 + 팀비블 수강생 여부) */
export interface Membership {
  grade: MemberGrade;
  points: number;
  /** 팀비블 수강생 (등급과 무관하게 운영진이 부여) */
  isTeambibl: boolean;
}

export const GUEST_MEMBERSHIP: Membership = { grade: 1, points: 0, isTeambibl: false };

// ── 권한 ────────────────────────────────────────────────────────
export interface Viewer {
  id: string;
  email: string;
  plan: string;
}

/** 커뮤니티 운영진(공지·자료실 작성, 게시판 관리, 타인 글 삭제) */
export function canModerateCommunity(user: Pick<Viewer, "email" | "plan"> | null): boolean {
  if (!user) return false;
  return isAdmin({ email: user.email, plan: user.plan }) || canEditInsights({ email: user.email, plan: user.plan });
}

/**
 * 로그인 없이 읽을 수 있는 공개 게시판(slug). 소유자 요청 2026-10-30: 비블 bibl 칼럼은 비회원도 열람.
 * 목록(/community?cat=column)과 글(/community/column/[id])만 열린다. 글쓰기·댓글·좋아요·다운로드는 그대로 로그인 필요.
 * 레이아웃 게이트는 middleware 가 붙이는 x-community-public 헤더로 이 경로만 통과시킨다(src/middleware.ts).
 */
export const PUBLIC_BOARD_SLUGS: readonly string[] = ["column"];

export function isPublicBoard(slug: string | null | undefined): boolean {
  return !!slug && PUBLIC_BOARD_SLUGS.includes(slug);
}

/**
 * 게시판 읽기 권한.
 * 커뮤니티는 비블랩 회원 전용이므로 로그인이 최소 조건이다. 단 공개 게시판(PUBLIC_BOARD_SLUGS)은 비회원도 읽는다
 * (레이아웃 게이트와 같은 규칙 — 클라이언트 내비게이션으로 게이트를 건너뛰어도 여기서 막힌다).
 * slug 를 넘기지 않으면(댓글 API 등) 공개 여부를 모르므로 로그인만 본다.
 * read_role 은 나중에 특정 게시판만 더 좁힐 때 쓰기 위해 남겨둔다.
 */
export function canReadBoard(
  board: Pick<Board, "read_role"> & { slug?: string | null },
  user: Viewer | null
): boolean {
  return !!user || isPublicBoard(board.slug);
}

/**
 * 게시판 글쓰기 권한.
 * write_role: all=새싹부터 · member=브론즈부터 · teambibl=팀비블 수강생 · staff=운영자만
 */
export function canWriteBoard(
  board: Pick<Board, "write_role">,
  user: Viewer | null,
  membership: Membership
): boolean {
  if (!user) return false;
  if (canModerateCommunity(user)) return true;
  switch (board.write_role) {
    case "all":
      return true;
    case "member":
      return membership.grade >= 2;
    case "teambibl":
      return membership.isTeambibl;
    case "staff":
      return false;
    default:
      return false;
  }
}

/** 글·댓글 수정/삭제 권한 (작성자 본인 또는 운영진) */
export function canManagePost(
  post: Pick<CommunityPost, "author_id">,
  user: Viewer | null
): boolean {
  if (!user) return false;
  if (post.author_id && post.author_id === user.id) return true;
  return canModerateCommunity(user);
}

// ── 표시 헬퍼 ───────────────────────────────────────────────────
export function formatFileSize(bytes: number): string {
  if (!bytes) return "0B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const v = bytes / Math.pow(1024, i);
  return `${v >= 10 || i === 0 ? Math.round(v) : v.toFixed(1)}${units[i]}`;
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return "방금";
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}일 전`;
  return new Date(iso).toLocaleDateString("ko-KR", { year: "2-digit", month: "2-digit", day: "2-digit" });
}

/** 브랜드 명의로 글·댓글을 쓰는 계정에 붙는 표시명 */
export const STAFF_AUTHOR_NAME = "비블 bibl";

/**
 * 브랜드 명의로 글을 쓰는 계정 목록 (소문자 이메일).
 * 여기 없는 계정은 운영진이라도 자기 이름으로 표시된다.
 */
export const BRAND_AUTHOR_EMAILS: string[] = [
  "bibl.content.official@gmail.com",
  "woojiyoun21@naver.com",
];

/** 브랜드 계정 글에 공통으로 쓰는 프로필 사진의 출처 계정 */
export const BRAND_AVATAR_EMAIL = "bibl.content.official@gmail.com";

/**
 * 글·댓글에 저장할 작성자명.
 * 브랜드 계정만 "비블 bibl"로 고정하고, 나머지는 모두 본인 이름으로 남는다.
 */
export function authorNameFor(
  user: Pick<Viewer, "email" | "plan">,
  firstName?: string | null
): string {
  if (BRAND_AUTHOR_EMAILS.includes((user.email || "").trim().toLowerCase())) {
    return STAFF_AUTHOR_NAME;
  }
  return displayName(firstName, user.email);
}

/** 작성자 표시명 (닉네임 없으면 이메일 앞부분 마스킹) */
export function displayName(name: string | null | undefined, email?: string | null): string {
  if (name && name.trim()) return name.trim();
  if (email) {
    const head = email.split("@")[0];
    return head.length <= 3 ? head : `${head.slice(0, 3)}***`;
  }
  return "비블 회원";
}

/** 목록 미리보기용 본문 요약 */
export function excerpt(content: string, max = 120): string {
  const flat = content.replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max)}…`;
}

/** 미리보기에서 뺄 줄: 본문 렌더러(PostContent)가 이미지·영상·유튜브로 그리는 주소 한 줄 */
const PREVIEW_MEDIA_LINE_RE =
  /^(?:https?:\/\/[^\s<>"']+\.(?:png|jpe?g|webp|gif|mp4|mov|webm)(?:\?[^\s<>"']*)?|\/api\/community\/image\?p=[^\s<>"']+|\/[A-Za-z0-9_\-/.]+\.(?:png|jpe?g|webp|gif|mp4|mov|webm)|https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)\S+)$/i;

/**
 * 표시용 본문 요약(메타 설명·미리보기). 이미지·영상·유튜브 줄과 '---' 줄을 빼고,
 * '## '·'> ' 표시는 떼어 글자만 남긴 뒤 excerpt 로 줄인다. 저장·검색에 쓰는 본문은 바꾸지 않는다.
 */
export function toPreviewText(content: string, max = 120): string {
  const text = content
    .split("\n")
    .map((line) => line.trim())
    .filter((t) => t !== "---" && !PREVIEW_MEDIA_LINE_RE.test(t))
    .map((t) => (t.startsWith("## ") ? t.slice(3) : t.startsWith("> ") ? t.slice(2) : t))
    .join("\n");
  return excerpt(text, max);
}

/** 게시판 목록을 그룹별로 묶는다 */
export function groupBoards(boards: Board[]): { group: string; boards: Board[] }[] {
  const map = new Map<string, Board[]>();
  for (const b of boards) {
    const list = map.get(b.group_name) ?? [];
    list.push(b);
    map.set(b.group_name, list);
  }
  return Array.from(map.entries()).map(([group, list]) => ({
    group,
    boards: list.sort((a, b) => a.sort_order - b.sort_order),
  }));
}
