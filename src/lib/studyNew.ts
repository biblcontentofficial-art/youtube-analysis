/**
 * 콘텐츠 스터디 새 게시물 표시(빨간 N)의 규칙. 서버와 브라우저가 같이 쓴다(자료 JSON 은 가져오지 않는다).
 * 소유자 요청 2026-12-22: "새 게시물 올리고 3일간 표시되게 해줘. 다 확인한 사람들 계정은 N 없애주고".
 */
export type StudyKind = "thumb" | "script" | "aesthetic";
export const STUDY_KINDS: readonly StudyKind[] = ["thumb", "script", "aesthetic"];
export type StudyPost = { no: number; date: string };
/** 새 게시물 가운데 아직 보지 않은 회차 번호 */
export type StudyUnseen = Record<StudyKind, number[]>;

/** 올린 날을 포함해 며칠 동안 새 게시물인지(한국 날짜 기준. 22일에 올리면 24일까지) */
export const STUDY_NEW_DAYS = 3;
const DAY_MS = 86_400_000;
const KST_MS = 9 * 3_600_000;

/** 회차 날짜('2026.12.22')가 지금 표시 기간 안인 회차 번호 */
export function newPostNos(posts: readonly StudyPost[], now: number = Date.now()): number[] {
  return posts
    .filter(({ date }) => {
      const m = /^(\d{4})\.(\d{1,2})\.(\d{1,2})$/.exec(date);
      if (!m) return false;
      const start = Date.UTC(+m[1], +m[2] - 1, +m[3]) - KST_MS;
      return now >= start && now < start + STUDY_NEW_DAYS * DAY_MS;
    })
    .map((p) => p.no);
}

/** 미감 스터디는 매일 올라와서 3일 치를 다 세면 N 이 늘 붙어 있다. 가장 새 회차 하나만 센다(posts 는 최신이 맨 앞) */
export function newAestheticNos(posts: readonly StudyPost[], now?: number): number[] {
  return newPostNos(posts.slice(0, 1), now);
}
