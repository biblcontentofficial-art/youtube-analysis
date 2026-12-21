"use client";

/**
 * 강의실 한 화면(소유자 요청 2026-12-21 '라이브클래스 강의 목록처럼, 강의를 누르면 딱 재생되게').
 * 데스크톱: 왼쪽 큰 플레이어 + 아래 'N강. 제목'·이전/다음·완료 | 오른쪽 커리큘럼 칸(주차별 접기, 전체 진도, 따로 스크롤).
 * 휴대폰: 플레이어가 네비 아래에 붙어 있고(고정 비율), 강의 정보와 커리큘럼은 그 아래로 이어진다.
 *
 * 바로 재생: 목록·이전/다음을 누르면 페이지를 다시 부르지 않고 같은 iframe 에 YouTube IFrame Player API 명령
 * loadVideoById 를 postMessage 로 보낸다(iframe_api 스크립트를 싣지 않아 CSP 그대로). 누른 처리 안에서 보내므로
 * 소리 있는 재생이 막히지 않는다(iframe allow="autoplay"). 주소는 history.pushState 로 /classroom/[slug]/[번호] 로 바꿔
 * 뒤로 가기·링크 공유가 되고, 뒤로 가기(popstate)도 같은 플레이어에서 강의만 바꾼다. 플레이어가 아직 준비되지 않았으면
 * iframe 주소를 바꿔 autoplay 로 띄운다.
 *
 * 진도: 플레이어가 보내는 시간·상태(infoDelivery·onStateChange)로 재생 중 15초마다·일시정지·강의를 바꿀 때·화면을 떠날 때
 * 본 위치를 저장하고, 90% 넘게 보거나 끝까지 보면 완료로 표시한다. 다시 열면 본 위치부터(완료했거나 끝 30초 안이면 처음부터).
 * 저장은 POST /api/classroom/progress(보통 fetch). 서버 액션은 쓰지 않는다: 액션이 진행 중일 때 주소를 바꾸면 Next 가
 * 그 결과를 버리고 화면을 서버에서 다시 받아 그려 플레이어가 새로 만들어진다(api/classroom/progress/route.ts).
 * 강의가 끝나면 다음 강의 안내를 플레이어 위에 띄운다(저절로 넘기지 않는다).
 *
 * 영상 ID 는 서버(ClassroomPage.tsx)가 권한을 확인한 멤버에게만 넘긴다. 이 컴포넌트는 멤버 화면에서만 그려진다.
 * 근거: DESIGN.md 6.26 사이드바 내비(현재 = surface-2 + 흰 왼쪽 막대, 완료 = 체크 맨 SVG fg-3 + sr-only) · 6.23 진도 막대 ·
 * 6.21 접기(aria-expanded·펼침 기호 rotate-180) · 6.5 버튼(흰 면은 다음 강의 안내 하나) · 6.4 실버 라벨
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { badgeClass } from "@/components/ui/badge";
import { buttonClass, cx } from "@/components/ui/button";
import { CheckIcon, ChevronDownIcon } from "@/components/ui/icons";
import { SKIP_LOADER_ATTR, SKIP_LOADER_STATE } from "@/app/_components/NavigationLoader";
import { formatDuration, formatTotal } from "./format";
import { GATE_LABEL_CLASS } from "./gateCopy";

export interface ClassroomLesson {
  id: string;
  no: number;
  title: string;
  weekTitle: string;
  durationSec: number | null;
  /** 멤버에게만 서버가 채운다. null 이면 '준비 중' */
  videoId: string | null;
}

export interface ClassroomSection {
  id: string;
  title: string;
  lessons: ClassroomLesson[];
}

/** 강의 id → 완료 여부·본 위치(초) */
export type ClassroomProgress = Record<string, { done: boolean; pos: number }>;

const YT_ORIGIN = "https://www.youtube-nocookie.com";
const PLAYER_ID = "classroom-player";
const SAVE_EVERY_MS = 15_000;
const AUTO_COMPLETE_RATIO = 0.9;
/** 영상 ID 를 알려 주지 않는 플레이어(유튜브 쪽 변경)라면 강의를 바꾸고 이만큼 지난 뒤부터 시간을 믿는다 */
const TRUST_AFTER_MS = 4000;

/**
 * 같은 탭에서 강의실을 떠났다 돌아올 때(Next 클라이언트 캐시가 앞서 받은 화면을 다시 쓸 수 있다) 이번 방문에서 바뀐
 * 진도와 마지막 강의를 덮어 쓴다. 회원마다 따로 둔다. 첫 화면을 그릴 때는 비어 있어 서버 HTML 과 같다.
 */
const sessions = new Map<string, { done: Map<string, boolean>; pos: Map<string, number>; lastLessonId: string | null }>();
function sessionFor(userId: string) {
  let s = sessions.get(userId);
  if (!s) {
    s = { done: new Map(), pos: new Map(), lastLessonId: null };
    sessions.set(userId, s);
  }
  return s;
}

/** 다시 열 때 시작 위치: 완료했거나 5초 안·끝 30초 안이면 처음부터 */
function resumeAt(lesson: ClassroomLesson, done: boolean, pos: number): number {
  if (done || pos <= 5) return 0;
  if (lesson.durationSec && pos >= lesson.durationSec - 30) return 0;
  return Math.floor(pos);
}

function embedSrc(videoId: string, origin: string, start: number, autoplay: boolean): string {
  return (
    `${YT_ORIGIN}/embed/${encodeURIComponent(videoId)}?rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(origin)}` +
    (start > 0 ? `&start=${start}` : "") +
    (autoplay ? "&autoplay=1" : "")
  );
}

/** 플레이어 메시지의 영상 ID(videoData.video_id 또는 videoUrl 의 v=) */
function reportedVideoId(info: Record<string, unknown>): string | null {
  const data = info.videoData as { video_id?: unknown } | undefined;
  if (data && typeof data.video_id === "string" && data.video_id) return data.video_id;
  if (typeof info.videoUrl === "string") {
    const m = /[?&]v=([A-Za-z0-9_-]{11})/.exec(info.videoUrl);
    if (m) return m[1];
  }
  return null;
}

type Track = {
  lessonId: string;
  videoId: string | null;
  /** 지금 재생 위치(초) */
  current: number;
  duration: number;
  /** 마지막으로 저장한 위치 */
  saved: number;
  /** 플레이어가 이 강의 영상을 틀고 있다고 확인됨(그 전 메시지는 앞 강의 것일 수 있어 버린다) */
  confirmed: boolean;
  switchedAt: number;
};

const linkSkipLoader = { [SKIP_LOADER_ATTR]: "" };

type ProgressOp = { op: "open" } | { op: "position"; positionSec: number } | { op: "complete"; done: boolean };

/** 진도 저장. 화면을 떠날 때도 끝까지 보내지게 keepalive. 실패하면 false */
async function sendProgress(lessonId: string, op: ProgressOp): Promise<boolean> {
  try {
    const res = await fetch("/api/classroom/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lessonId, ...op }),
      cache: "no-store",
      keepalive: true,
    });
    if (!res.ok) return false;
    const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
    return data?.ok === true;
  } catch {
    return false;
  }
}

/**
 * 강의 정보 줄의 보조 버튼(DESIGN 6.5 보조 · 높이 44px). 360px 폭에서도 완료·이전·다음이 한 줄에 들어가게
 * 640 미만은 좌우 여백만 줄인다(buttonClass 의 px-5 와 겹치지 않게 같은 레시피를 그대로 적음).
 */
const ROW_BUTTON =
  "inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-control border border-line-strong bg-surface px-3.5 text-body font-semibold text-fg transition-colors duration-150 hover:border-line-hover hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-40 sm:px-4";

/** 플레이어·강의 정보 폭: 남는 폭 전부, 다만 강의 정보까지 한 화면에 들어오게 화면 높이로 상한(1024 이상) */
const STAGE_WIDTH = "mx-auto w-full lg:max-w-[max(36rem,calc((100dvh-var(--nav-h)-14.5rem)*16/9))]";

export default function Classroom({
  slug,
  userId,
  courseTitle,
  summary,
  sections,
  progress: initialProgress,
  initialLessonId,
  fromResume,
}: {
  slug: string;
  userId: string;
  courseTitle: string;
  /** 열람 기간 한 줄(멤버십 이번 기간 끝 등) */
  summary: string | null;
  sections: ClassroomSection[];
  progress: ClassroomProgress;
  /** 처음 띄울 강의(주소의 번호, 없으면 이어서 볼 강의) */
  initialLessonId: string;
  /** 주소에 강의 번호 없이 들어왔다(/classroom/[slug]) */
  fromResume: boolean;
}) {
  const lessons = useMemo(() => sections.flatMap((s) => s.lessons), [sections]);
  const byId = useMemo(() => new Map(lessons.map((l) => [l.id, l])), [lessons]);
  const byNo = useMemo(() => new Map(lessons.map((l) => [l.no, l])), [lessons]);
  const basePath = `/classroom/${slug}`;

  /** 주소의 강의(번호 없는 주소면 null, 강의실 주소가 아니면 undefined) */
  const lessonFromLocation = useCallback((): ClassroomLesson | null | undefined => {
    if (typeof window === "undefined") return undefined;
    const path = window.location.pathname.replace(/\/+$/, "");
    if (path === basePath) return null;
    if (!path.startsWith(`${basePath}/`)) return undefined;
    const no = path.slice(basePath.length + 1);
    return /^\d{1,4}$/.test(no) ? byNo.get(Number(no)) : undefined;
  }, [basePath, byNo]);

  const [currentId, setCurrentId] = useState<string>(() => {
    const fromUrl = lessonFromLocation();
    if (fromUrl) return fromUrl.id;
    const last = sessionFor(userId).lastLessonId;
    if (fromResume && last && byId.has(last)) return last;
    return initialLessonId;
  });
  const [done, setDone] = useState<Set<string>>(() => {
    const s = new Set(Object.entries(initialProgress).filter(([, p]) => p.done).map(([id]) => id));
    for (const [id, d] of sessionFor(userId).done) {
      if (d) s.add(id);
      else s.delete(id);
    }
    return s;
  });
  const positions = useRef<Map<string, number> | null>(null);
  if (positions.current === null) {
    const m = new Map(Object.entries(initialProgress).map(([id, p]) => [id, p.pos]));
    for (const [id, pos] of sessionFor(userId).pos) m.set(id, pos);
    positions.current = m;
  }

  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [frameSrc, setFrameSrc] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [pendingDone, setPendingDone] = useState(false);

  const current = byId.get(currentId) ?? lessons[0];
  const index = lessons.findIndex((l) => l.id === current.id);
  const prev = index > 0 ? lessons[index - 1] : null;
  const next = index + 1 < lessons.length ? lessons[index + 1] : null;
  const isDone = done.has(current.id);

  const frameRef = useRef<HTMLIFrameElement>(null);
  const listRef = useRef<HTMLElement>(null);
  const originRef = useRef("");
  const frameSrcRef = useRef<string | null>(null);
  const bridge = useRef({ heard: false, ready: false, everReported: false });
  const helloTimer = useRef<number | undefined>(undefined);
  const track = useRef<Track>({
    lessonId: current.id,
    videoId: current.videoId,
    current: 0,
    duration: current.durationSec ?? 0,
    saved: 0,
    confirmed: false,
    switchedAt: 0,
  });
  /** 저절로 완료하지 않을 강의(이미 완료했거나, 보는 중에 완료를 취소함) */
  const noAutoComplete = useRef<Set<string>>(new Set(done));
  const doneRef = useRef(done);
  doneRef.current = done;
  const currentRef = useRef(current);
  currentRef.current = current;
  const reveal = useRef<"center" | "nearest" | null>("center");

  // ─── 플레이어 명령(postMessage, YouTube IFrame Player API 와 같은 형식) ─────────────
  const post = useCallback((msg: Record<string, unknown>) => {
    frameRef.current?.contentWindow?.postMessage(JSON.stringify({ ...msg, id: PLAYER_ID, channel: "widget" }), YT_ORIGIN);
  }, []);
  const command = useCallback((func: string, args: unknown[] = []) => post({ event: "command", func, args }), [post]);

  const showFrame = useCallback((src: string) => {
    if (frameSrcRef.current === src) return;
    frameSrcRef.current = src;
    bridge.current.heard = false;
    bridge.current.ready = false;
    setFrameSrc(src);
  }, []);

  /** iframe 문서가 뜰 때마다 플레이어가 답할 때까지 'listening' 을 보낸다(답이 오면 시간·상태를 보내 준다) */
  const onFrameLoad = useCallback(() => {
    window.clearInterval(helloTimer.current);
    let tries = 0;
    helloTimer.current = window.setInterval(() => {
      if (bridge.current.heard || tries++ > 60) {
        window.clearInterval(helloTimer.current);
        return;
      }
      post({ event: "listening" });
    }, 250);
  }, [post]);

  // ─── 진도 ─────────────────────────────────────────────
  const setLessonDone = useCallback(
    (lessonId: string, value: boolean, manual: boolean) => {
      const session = sessionFor(userId);
      const before = doneRef.current.has(lessonId);
      const apply = (v: boolean) => {
        session.done.set(lessonId, v);
        setDone((s) => {
          if (s.has(lessonId) === v) return s;
          const n = new Set(s);
          if (v) n.add(lessonId);
          else n.delete(lessonId);
          return n;
        });
      };
      if (manual) {
        setError(null);
        setPendingDone(true);
        // 보는 중에 완료를 취소했으면 이 강의를 다시 고를 때까지 저절로 완료하지 않는다
        if (!value) noAutoComplete.current.add(lessonId);
      }
      apply(value);
      sendProgress(lessonId, { op: "complete", done: value }).then((ok) => {
        if (manual) setPendingDone(false);
        if (ok) return;
        // 저절로 완료하다 실패했으면 이번에 보는 동안은 다시 보내지 않는다(메시지마다 다시 보내지 않게)
        apply(before);
        if (manual) setError("저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.");
      });
    },
    [userId],
  );

  /** 본 위치 저장(5초 넘게 바뀌었을 때만) */
  const save = useCallback(() => {
    const t = track.current;
    if (!t.confirmed || !t.videoId) return;
    const sec = Math.floor(t.current);
    if (Math.abs(sec - t.saved) < 5) return;
    t.saved = sec;
    positions.current?.set(t.lessonId, sec);
    sessionFor(userId).pos.set(t.lessonId, sec);
    void sendProgress(t.lessonId, { op: "position", positionSec: sec });
  }, [userId]);

  const finish = useCallback(() => {
    const id = track.current.lessonId;
    if (noAutoComplete.current.has(id) || doneRef.current.has(id)) return;
    noAutoComplete.current.add(id);
    setLessonDone(id, true, false);
  }, [setLessonDone]);

  // ─── 강의 바꾸기 ───────────────────────────────────────
  const selectLesson = useCallback(
    (lesson: ClassroomLesson, how: { push: boolean }) => {
      if (lesson.id === currentRef.current.id) return;
      save();

      const doneNow = doneRef.current.has(lesson.id);
      const start = resumeAt(lesson, doneNow, positions.current?.get(lesson.id) ?? 0);
      track.current = {
        lessonId: lesson.id,
        videoId: lesson.videoId,
        current: start,
        duration: lesson.durationSec ?? 0,
        saved: start,
        confirmed: false,
        switchedAt: Date.now(),
      };
      noAutoComplete.current = new Set(doneNow ? [lesson.id] : []);
      setCurrentId(lesson.id);
      setEnded(false);
      setPlaying(false);
      setError(null);
      setAnnounce(`${lesson.no}강 ${lesson.title}`);
      setCollapsed((c) => {
        const sec = sections.find((s) => s.lessons.some((l) => l.id === lesson.id));
        if (!sec || !c.has(sec.id)) return c;
        const n = new Set(c);
        n.delete(sec.id);
        return n;
      });
      reveal.current = "nearest";

      if (lesson.videoId) {
        if (frameRef.current && bridge.current.ready) {
          // 누른 처리 안에서 바로 보낸다(소리 있는 재생이 막히지 않게)
          command("loadVideoById", [{ videoId: lesson.videoId, startSeconds: start }]);
        } else if (originRef.current) {
          // 플레이어가 아직 준비되지 않았다(첫 강의가 '준비 중'이었거나 막 열린 참): 주소로 새로 띄우며 바로 재생
          showFrame(embedSrc(lesson.videoId, originRef.current, start, true));
        }
      } else if (bridge.current.ready) {
        command("pauseVideo");
      }

      if (how.push) {
        window.history.pushState({ [SKIP_LOADER_STATE]: true }, "", `${basePath}/${lesson.no}`);
      }
      sessionFor(userId).lastLessonId = lesson.id;
      void sendProgress(lesson.id, { op: "open" });
    },
    [basePath, command, save, sections, showFrame, userId],
  );

  /** 목록·이전/다음·다음 강의 안내 링크. 새 탭(Ctrl·Cmd·가운데 버튼)으로 열면 원래 링크대로 */
  const onLessonClick = (e: React.MouseEvent<HTMLAnchorElement>, lesson: ClassroomLesson) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    selectLesson(lesson, { push: true });
  };

  const replay = () => {
    setEnded(false);
    command("seekTo", [0, true]);
    command("playVideo");
  };

  // ─── 처음 열 때: 플레이어 띄우기(자동 재생 없이, 이어 볼 위치부터) ──────────────
  useEffect(() => {
    originRef.current = window.location.origin;
    const first = currentRef.current;
    const start = resumeAt(first, doneRef.current.has(first.id), positions.current?.get(first.id) ?? 0);
    track.current = { ...track.current, lessonId: first.id, videoId: first.videoId, current: start, saved: start, switchedAt: Date.now() };
    if (first.videoId) showFrame(embedSrc(first.videoId, originRef.current, start, false));
    sessionFor(userId).lastLessonId = first.id;
    void sendProgress(first.id, { op: "open" });
    // 처음 한 번만(이후 강의 바꾸기는 selectLesson 이 맡는다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── 플레이어 메시지 받기 · 주기 저장 · 떠날 때 저장 ─────────────────────
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const frame = frameRef.current;
      if (!frame || e.origin !== YT_ORIGIN || e.source !== frame.contentWindow || typeof e.data !== "string") return;
      let msg: { event?: string; info?: unknown };
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      const b = bridge.current;
      if (!b.heard) {
        b.heard = true;
        // 상태 바뀜을 따로 받는다(infoDelivery 의 playerState 와 같은 값, 겹쳐도 괜찮다)
        command("addEventListener", ["onStateChange"]);
      }
      if (msg.event === "onReady" || msg.event === "initialDelivery") b.ready = true;

      const t = track.current;
      const info =
        (msg.event === "infoDelivery" || msg.event === "initialDelivery") && msg.info && typeof msg.info === "object"
          ? (msg.info as Record<string, unknown>)
          : null;
      if (info) {
        const vid = reportedVideoId(info);
        if (vid) b.everReported = true;
        if (!t.confirmed && t.videoId && vid === t.videoId) t.confirmed = true;
      }
      // 영상 ID 를 한 번도 알려 주지 않는 플레이어면 강의를 바꾸고 조금 지난 뒤부터 믿는다
      if (!t.confirmed && t.videoId && !b.everReported && Date.now() - t.switchedAt > TRUST_AFTER_MS) t.confirmed = true;
      // 확인 전 메시지는 앞 강의 영상의 것일 수 있어 버린다('준비 중' 강의는 늘 버림)
      if (!t.confirmed) return;

      let state: number | null = null;
      if (msg.event === "onStateChange" && typeof msg.info === "number") state = msg.info;
      if (info) {
        if (typeof info.currentTime === "number") t.current = info.currentTime;
        if (typeof info.duration === "number" && info.duration > 0) t.duration = info.duration;
        if (typeof info.playerState === "number") state = info.playerState;
      }

      if (t.duration > 0 && t.current / t.duration >= AUTO_COMPLETE_RATIO) finish();
      if (state === null) return;
      // 1 재생 · 2 일시정지 · 0 끝 · 3 버퍼링 · -1 시작 전 · 5 준비됨
      if (state === 1) {
        setPlaying(true);
        setEnded(false);
      } else if (state === 2) {
        setPlaying(false);
        save();
      } else if (state === 0) {
        setPlaying(false);
        save();
        finish();
        setEnded(true);
      } else if (state === -1 || state === 5) {
        setPlaying(false);
      }
    };
    window.addEventListener("message", onMessage);

    const tick = window.setInterval(save, SAVE_EVERY_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", save);
    return () => {
      save();
      window.removeEventListener("message", onMessage);
      window.clearInterval(tick);
      window.clearInterval(helloTimer.current);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", save);
    };
  }, [command, finish, save]);

  // ─── 뒤로·앞으로 가기: 같은 플레이어에서 그 주소의 강의로 ─────────────────────
  useEffect(() => {
    const onPop = () => {
      const fromUrl = lessonFromLocation();
      if (fromUrl === undefined) return; // 강의실 밖으로 나감(Next 가 처리)
      const target = fromUrl ?? byId.get(initialLessonId);
      if (target) selectLesson(target, { push: false });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [byId, initialLessonId, lessonFromLocation, selectLesson]);

  // ─── 탭 제목에 지금 강의 ─────────────────────────────────
  const baseTitle = useRef<string | null>(null);
  useEffect(() => {
    if (baseTitle.current === null) baseTitle.current = document.title;
    document.title = `${current.no}강 ${current.title} · ${baseTitle.current}`;
  }, [current.no, current.title]);

  // ─── 커리큘럼 칸에서 지금 강의가 보이게(칸이 따로 스크롤될 때만, 페이지는 움직이지 않음) ──────
  useEffect(() => {
    const how = reveal.current;
    reveal.current = null;
    const box = listRef.current;
    const item = box?.querySelector<HTMLElement>(`[data-lesson-id="${current.id}"]`);
    if (!how || !box || !item || box.scrollHeight <= box.clientHeight) return;
    const boxRect = box.getBoundingClientRect();
    const r = item.getBoundingClientRect();
    if (how === "center") {
      box.scrollTop += r.top - boxRect.top - box.clientHeight / 2 + r.height / 2;
    } else if (r.top < boxRect.top) {
      box.scrollTop += r.top - boxRect.top - 8;
    } else if (r.bottom > boxRect.bottom) {
      box.scrollTop += r.bottom - boxRect.bottom + 8;
    }
  }, [current.id, collapsed]);

  const toggleWeek = (id: string) =>
    setCollapsed((c) => {
      const n = new Set(c);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const totalSec = useMemo(() => lessons.reduce((acc, l) => acc + (l.durationSec ?? 0), 0), [lessons]);
  const doneCount = lessons.reduce((acc, l) => acc + (done.has(l.id) ? 1 : 0), 0);
  const pct = lessons.length ? Math.round((doneCount / lessons.length) * 100) : 0;
  const href = (l: ClassroomLesson) => `${basePath}/${l.no}`;
  const duration = formatDuration(current.durationSec);

  return (
    <main
      id="main"
      data-classroom-app=""
      className="lg:grid lg:h-[calc(100dvh-var(--nav-h))] lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_minmax(0,1fr)] lg:overflow-hidden xl:grid-cols-[minmax(0,1fr)_420px]"
    >
      {/* 플레이어: 휴대폰은 네비 아래에 붙어 커리큘럼을 내려도 보인다(그래서 main 바로 아래에 둔다) */}
      <div className="sticky top-[var(--nav-h)] z-30 bg-canvas lg:static lg:col-start-1 lg:row-start-1 lg:px-8 lg:pt-6">
        <div className={STAGE_WIDTH}>
          <div className="relative aspect-video w-full overflow-hidden bg-surface-2 lg:rounded-card lg:border lg:border-line">
            {frameSrc && (
              <iframe
                ref={frameRef}
                src={frameSrc}
                title={`${current.no}강 ${current.title}`}
                onLoad={onFrameLoad}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className={cx("absolute inset-0 size-full", !current.videoId && "invisible")}
              />
            )}

            {!current.videoId && (
              <div className="absolute inset-0 flex flex-col items-start justify-center gap-2 bg-surface-2 p-6 md:p-10">
                <p className="text-ui font-semibold text-fg">이 강의 영상은 준비하고 있습니다</p>
                <p className="text-body-sm text-fg-3">올라오는 대로 이 자리에서 바로 볼 수 있습니다. 다른 강의부터 들어 주세요.</p>
              </div>
            )}

            {ended && next && current.videoId && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-canvas/80 p-4 text-center md:gap-3">
                <p className="text-body-sm text-fg-3">다음 강의</p>
                <p className="line-clamp-2 max-w-md text-body font-semibold text-fg md:text-title">
                  {next.no}강. {next.title}
                </p>
                <div className="mt-1 flex flex-wrap justify-center gap-2">
                  <Link
                    href={href(next)}
                    prefetch={false}
                    {...linkSkipLoader}
                    onClick={(e) => onLessonClick(e, next)}
                    className={buttonClass()}
                  >
                    다음 강의 보기
                  </Link>
                  <button type="button" onClick={replay} className={buttonClass({ variant: "secondary" })}>
                    다시 보기
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 강의 정보: 'N강. 제목' · 주차 · 완료 · 이전/다음 */}
      <div className="relative px-6 pb-8 pt-4 lg:col-start-1 lg:row-start-2 lg:overflow-y-auto lg:px-8 lg:pb-6">
        <div className={STAGE_WIDTH}>
          <p className="tnum text-ui text-fg-3">
            {current.weekTitle}
            {duration ? ` · ${duration}` : ""}
          </p>
          <h1 className="mt-1.5 text-h4 text-fg lg:text-title">
            <span className="tnum">{current.no}강.</span> {current.title}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-1.5 sm:gap-2">
            {isDone ? (
              <>
                <p className="inline-flex h-11 items-center gap-2 pr-1 text-body font-semibold text-fg">
                  <CheckIcon size={20} />
                  완료한 강의
                </p>
                <button
                  type="button"
                  aria-label="완료 취소"
                  aria-disabled={pendingDone}
                  onClick={() => !pendingDone && setLessonDone(current.id, false, true)}
                  className={cx(buttonClass({ variant: "ghost", size: "sm" }), "pointer-coarse:h-11", pendingDone && "opacity-40")}
                >
                  취소
                </button>
              </>
            ) : (
              <button
                type="button"
                aria-disabled={pendingDone}
                onClick={() => !pendingDone && setLessonDone(current.id, true, true)}
                className={cx(ROW_BUTTON, pendingDone && "opacity-40")}
              >
                <CheckIcon size={16} />
                완료로 표시
              </button>
            )}

            <nav aria-label="이전·다음 강의" className="ml-auto flex items-center gap-1.5 sm:gap-2">
              {prev ? (
                <Link
                  href={href(prev)}
                  prefetch={false}
                  {...linkSkipLoader}
                  onClick={(e) => onLessonClick(e, prev)}
                  aria-label={`이전 강의: ${prev.no}강 ${prev.title}`}
                  className={ROW_BUTTON}
                >
                  <span aria-hidden="true">←</span> 이전<span className="hidden sm:inline"> 강의</span>
                </Link>
              ) : (
                <button type="button" disabled className={ROW_BUTTON}>
                  <span aria-hidden="true">←</span> 이전<span className="hidden sm:inline"> 강의</span>
                </button>
              )}
              {next ? (
                <Link
                  href={href(next)}
                  prefetch={false}
                  {...linkSkipLoader}
                  onClick={(e) => onLessonClick(e, next)}
                  aria-label={`다음 강의: ${next.no}강 ${next.title}`}
                  className={ROW_BUTTON}
                >
                  다음<span className="hidden sm:inline"> 강의</span> <span aria-hidden="true">→</span>
                </Link>
              ) : (
                <button type="button" disabled className={ROW_BUTTON}>
                  다음<span className="hidden sm:inline"> 강의</span> <span aria-hidden="true">→</span>
                </button>
              )}
            </nav>
          </div>
          <p role="status" className="text-body-sm text-negative empty:hidden">
            {error ?? ""}
          </p>
          <p aria-live="polite" className="sr-only">
            {announce}
          </p>
        </div>
      </div>

      {/* 오른쪽(휴대폰은 아래): 커리큘럼 */}
      <aside
        aria-labelledby="classroom-curriculum-title"
        className="border-t border-line bg-surface lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:min-h-0 lg:flex-col lg:border-l lg:border-t-0"
      >
        <div className="shrink-0 border-b border-line px-6 py-4 lg:px-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id="classroom-curriculum-title" className="min-w-0 text-lead font-semibold leading-snug text-fg">
              {courseTitle}
            </h2>
            <span lang="en" aria-hidden="true" className={cx(GATE_LABEL_CLASS, "mt-1 shrink-0")}>
              CLASSROOM
            </span>
          </div>
          <p className="tnum mt-2 text-ui text-fg-3">
            <span className="font-semibold text-fg">{doneCount}</span> / {lessons.length}강 완료
            {totalSec > 0 ? ` · 총 ${formatTotal(totalSec)}` : ""}
          </p>
          <div
            role="progressbar"
            aria-label="강의 진도"
            aria-valuemin={0}
            aria-valuemax={lessons.length}
            aria-valuenow={doneCount}
            className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3"
          >
            <div className="h-full bg-chart-1" style={{ width: `${pct}%` }} />
          </div>
          {summary && <p className="mt-2 text-body-sm text-fg-3">{summary}</p>}
        </div>

        {/* relative: 안의 sr-only(absolute) 글자가 목록 밖 페이지 높이를 늘리지 않게 이 칸 안에 가둔다 */}
        <nav
          ref={listRef}
          aria-label="커리큘럼"
          className="relative lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain"
        >
          {sections.map((sec) => {
            const open = !collapsed.has(sec.id);
            const weekDone = sec.lessons.reduce((acc, l) => acc + (done.has(l.id) ? 1 : 0), 0);
            const listId = `week-${sec.id}`;
            return (
              <section key={sec.id} className="border-b border-line-soft">
                <h3>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={listId}
                    onClick={() => toggleWeek(sec.id)}
                    className="flex min-h-14 w-full items-center gap-3 px-6 py-3 text-left transition-colors duration-150 hover:bg-surface-2 lg:px-5"
                  >
                    <span className="min-w-0 flex-1 text-body font-semibold text-fg">{sec.title}</span>
                    <span className="tnum shrink-0 text-body-sm text-fg-3">
                      <span aria-hidden="true">
                        {weekDone}/{sec.lessons.length}
                      </span>
                      <span className="sr-only">
                        {sec.lessons.length}강 중 {weekDone}강 완료
                      </span>
                    </span>
                    <ChevronDownIcon
                      size={18}
                      className={cx("text-fg-3 transition-transform duration-150", open && "rotate-180")}
                    />
                  </button>
                </h3>
                <ol id={listId} hidden={!open} className="pb-2">
                  {sec.lessons.map((l) => {
                    const isCurrent = l.id === current.id;
                    const lessonDone = done.has(l.id);
                    const length = formatDuration(l.durationSec);
                    return (
                      <li key={l.id}>
                        <Link
                          href={href(l)}
                          prefetch={false}
                          {...linkSkipLoader}
                          data-lesson-id={l.id}
                          aria-current={isCurrent ? "page" : undefined}
                          onClick={(e) => onLessonClick(e, l)}
                          className={cx(
                            "relative flex min-h-12 items-start gap-3 px-6 py-3 transition-colors duration-150 hover:bg-surface-2 lg:px-5",
                            isCurrent && "bg-surface-2 before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-accent",
                          )}
                        >
                          <span className="min-w-0 flex-1">
                            <span className={cx("block text-body leading-snug", isCurrent ? "font-semibold text-fg" : "text-fg-2")}>
                              <span className={cx("tnum", isCurrent ? "text-fg" : "text-fg-3")}>{l.no}강</span> {l.title}
                            </span>
                            <span className="tnum mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-body-sm text-fg-3">
                              {isCurrent && playing && <span className="font-semibold text-fg-2">재생 중</span>}
                              {isCurrent && playing && length && <span aria-hidden="true">·</span>}
                              {length && <span>{length}</span>}
                              {!l.videoId && <span className={badgeClass("neutral")}>준비 중</span>}
                            </span>
                          </span>
                          {lessonDone && (
                            <span className="mt-0.5 shrink-0 text-fg-3">
                              <CheckIcon size={18} />
                              <span className="sr-only">완료</span>
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </nav>
      </aside>
    </main>
  );
}
