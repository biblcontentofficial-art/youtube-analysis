/**
 * 새 게시물 표시(빨간 N)의 브라우저 상태. 네비·스터디 탭·회차 목록이 한 값을 같이 본다.
 * 네비(SiteNav)가 한 번 읽고, 회차를 열면 MarkStudySeen 이 본 것으로 적으며 바로 갱신한다.
 */
import { useEffect, useSyncExternalStore } from "react";
import { STUDY_KINDS, newPostNos, type StudyKind, type StudyPost, type StudyUnseen } from "@/lib/studyNew";

const NONE: StudyUnseen = { thumb: [], script: [], aesthetic: [] };
let state = NONE;
let version = 0;
const listeners = new Set<() => void>();

function set(next: StudyUnseen) {
  state = next;
  version += 1;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function useStudyUnseen(): StudyUnseen {
  return useSyncExternalStore(subscribe, () => state, () => NONE);
}

async function request(init?: RequestInit): Promise<StudyUnseen | null> {
  try {
    const r = await fetch("/api/study/new", { cache: "no-store", ...init });
    const d = r.ok ? ((await r.json()) as Partial<StudyUnseen>) : null;
    return d && STUDY_KINDS.every((k) => Array.isArray(d[k])) ? (d as StudyUnseen) : null;
  } catch {
    return null;
  }
}

/**
 * 네비가 부른다. 로그인 회원은 서버에서 계정별로 읽고, 로그아웃 방문자는 표시 기간만 따진다(요청 없음).
 * posts: 썸네일 스터디 최근 회차(루트 레이아웃이 빌드 때 넣어 준다)
 */
export function useLoadStudyUnseen(posts: StudyPost[], userId: string | null, loaded: boolean) {
  useEffect(() => {
    if (!loaded) return;
    if (!userId) {
      set({ ...NONE, thumb: newPostNos(posts) });
      return;
    }
    set(NONE);
    const at = version;
    void request().then((d) => {
      // 읽는 사이 회차를 열어 이미 갱신됐거나 계정이 바뀌었으면 버린다
      if (d && version === at) set(d);
    });
  }, [posts, userId, loaded]);
}

export async function markStudySeen(kind: StudyKind, no: number) {
  const d = await request({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, no }),
  });
  if (d) set(d);
}
