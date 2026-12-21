"use client";

/**
 * 강의 재생(youtube-nocookie, rel=0)과 완료 표시. 서버가 권한을 확인한 뒤에만 이 컴포넌트에 영상 ID 를 넘긴다.
 *
 * 본 위치 저장: 유튜브 iframe 에 'listening' 메시지를 보내면 플레이어가 현재 시간·상태를 postMessage 로 알려 준다
 * (iframe_api 스크립트 없이, CSP 그대로). 재생 중 15초마다·화면을 떠날 때 저장하고, 90% 넘게 보면 완료로 표시한다.
 * 메시지가 오지 않으면(유튜브 쪽 변경) 위치 저장만 빠지고 완료 버튼은 그대로 쓴다.
 * 다시 열면 저장한 위치부터(끝 30초 안이거나 완료한 강의는 처음부터).
 */
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { buttonClass, cx } from "@/components/ui/button";
import { CheckIcon } from "@/components/ui/icons";
import { openLessonAction, saveLessonPositionAction, setLessonCompleteAction } from "../actions";

const YT_ORIGIN = "https://www.youtube-nocookie.com";
const SAVE_EVERY_MS = 15_000;
const AUTO_COMPLETE_RATIO = 0.9;

export default function LessonPlayer({
  lessonId,
  videoId,
  title,
  durationSec,
  startSec,
  completed: completedProp,
}: {
  lessonId: string;
  videoId: string;
  title: string;
  durationSec: number | null;
  startSec: number;
  completed: boolean;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [origin, setOrigin] = useState<string | null>(null);
  const [completed, setCompleted] = useState(completedProp);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const time = useRef({ current: 0, duration: durationSec ?? 0, saved: startSec, heard: false });
  const autoDone = useRef(completedProp);

  // 서버가 다시 그리면(완료 표시 뒤) 받은 값으로 맞춘다
  useEffect(() => {
    setCompleted(completedProp);
    autoDone.current = completedProp;
  }, [completedProp]);

  // iframe 주소에 사이트 주소(origin)를 넣어야 플레이어가 이 창으로 메시지를 보낸다
  useEffect(() => {
    setOrigin(window.location.origin);
    openLessonAction(lessonId).catch(() => {});
  }, [lessonId]);

  const save = useCallback(() => {
    const t = time.current;
    if (!t.heard || Math.abs(t.current - t.saved) < 5) return;
    t.saved = t.current;
    saveLessonPositionAction(lessonId, t.current).catch(() => {});
  }, [lessonId]);

  const toggleComplete = useCallback(
    (done: boolean) => {
      setFailed(false);
      startTransition(async () => {
        const res = await setLessonCompleteAction(lessonId, done).catch(() => ({ ok: false }));
        if (res.ok) {
          setCompleted(done);
          autoDone.current = done;
        } else setFailed(true);
      });
    },
    [lessonId],
  );

  // 플레이어 메시지 받기
  useEffect(() => {
    if (!origin) return;
    const frame = frameRef.current;
    if (!frame) return;

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT_ORIGIN || e.source !== frame.contentWindow || typeof e.data !== "string") return;
      let msg: { event?: string; info?: unknown };
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      const t = time.current;
      const finish = () => {
        if (autoDone.current) return;
        autoDone.current = true;
        toggleComplete(true);
      };
      // 상태: onStateChange(숫자) 또는 infoDelivery 의 playerState. 1 재생 · 2 일시정지 · 0 끝
      let state: number | null = null;
      if (msg.event === "onStateChange" && typeof msg.info === "number") state = msg.info;
      if ((msg.event === "infoDelivery" || msg.event === "initialDelivery") && msg.info && typeof msg.info === "object") {
        const info = msg.info as { currentTime?: number; duration?: number; playerState?: number };
        t.heard = true;
        if (typeof info.currentTime === "number") t.current = info.currentTime;
        if (typeof info.duration === "number" && info.duration > 0) t.duration = info.duration;
        if (typeof info.playerState === "number") state = info.playerState;
        if (t.duration > 0 && t.current / t.duration >= AUTO_COMPLETE_RATIO) finish();
      }
      if (state === 2) save();
      if (state === 0) {
        save();
        finish();
      }
    };
    window.addEventListener("message", onMessage);

    // 플레이어가 답할 때까지 'listening' 을 몇 번 보낸다
    let tries = 0;
    const hello = window.setInterval(() => {
      if (time.current.heard || tries++ > 40) return window.clearInterval(hello);
      frame.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: lessonId, channel: "widget" }), YT_ORIGIN);
    }, 500);

    // 재생 중에는 currentTime 이 계속 오므로 15초마다 저장(5초 넘게 바뀌지 않았으면 save 가 건너뜀)
    const tick = window.setInterval(save, SAVE_EVERY_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", save);

    return () => {
      save();
      window.removeEventListener("message", onMessage);
      window.clearInterval(hello);
      window.clearInterval(tick);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", save);
    };
  }, [origin, lessonId, save, toggleComplete]);

  const resume = !completedProp && startSec > 5 && (!durationSec || startSec < durationSec - 30) ? startSec : 0;
  const src = origin
    ? `${YT_ORIGIN}/embed/${encodeURIComponent(videoId)}?rel=0&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(origin)}${
        resume ? `&start=${Math.floor(resume)}` : ""
      }`
    : null;

  return (
    <div>
      <div className="relative aspect-video w-full overflow-hidden rounded-card border border-line bg-surface-2">
        {src && (
          <iframe
            ref={frameRef}
            src={src}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            className="absolute inset-0 size-full"
          />
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {completed ? (
          <>
            <p className="inline-flex items-center gap-2 text-ui font-semibold text-fg">
              <CheckIcon size={20} />
              완료한 강의입니다
            </p>
            <button
              type="button"
              onClick={() => !pending && toggleComplete(false)}
              aria-disabled={pending}
              className={cx(buttonClass({ variant: "ghost", size: "sm" }), "pointer-coarse:h-11", pending && "opacity-40")}
            >
              완료 취소
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => !pending && toggleComplete(true)}
            aria-disabled={pending}
            aria-busy={pending}
            className={cx(buttonClass({ variant: "secondary" }), pending && "opacity-40")}
          >
            <CheckIcon size={16} />
            완료로 표시
          </button>
        )}
        <p role="status" className="text-body-sm text-negative">
          {failed ? "저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요." : ""}
        </p>
      </div>
    </div>
  );
}
