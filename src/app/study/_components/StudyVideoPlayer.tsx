"use client";

/**
 * 스터디 썸네일 → 누르면 그 자리에서 유튜브 영상 재생(소유자 요청 2026-12-22, 썸네일·원고 스터디 공용).
 * 썸네일을 보고 배우는 화면이라 가운데 재생 단추는 마우스를 올리거나 키보드로 왔을 때만 띄운다. 평소에는 오른쪽 아래 길이 표시에 ▶ 가 붙는다.
 * 누르기 전에는 유튜브 플레이어를 받지 않는다. 회차를 옮기면 처음 상태로 돌아가도록 부르는 쪽에서 key 를 준다.
 */
import { useEffect, useRef, useState } from "react";
import { PlayIcon } from "@/components/ui/icons";

export default function StudyVideoPlayer({
  id,
  title,
  image,
  alt,
  duration,
}: {
  /** 유튜브 영상 ID. 없으면 그림만 보여 준다 */
  id?: string;
  title: string;
  image: string;
  alt: string;
  /** 썸네일 오른쪽 아래에 적는 길이. 작은 썸네일에서는 글자를 가리지 않게 빼고 ▶ 만 둔다 */
  duration?: string;
}) {
  const [playing, setPlaying] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  // 누른 단추가 사라지므로 키보드 초점을 플레이어로 옮긴다
  useEffect(() => {
    if (playing) frame.current?.focus();
  }, [playing]);

  const picture = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={image} alt={alt} width={1280} height={720} className="h-auto w-full" />
  );
  const chip = "tnum absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md border border-line-strong bg-canvas/80 px-1.5 py-0.5 text-caption font-semibold text-fg";

  return (
    <div>
      <figure className="relative overflow-hidden rounded-panel border border-line bg-surface-2">
        {playing && id ? (
          <iframe
            ref={frame}
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`}
            title={title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            className="block aspect-video w-full"
          />
        ) : id ? (
          <button type="button" onClick={() => setPlaying(true)} aria-label={`영상 재생, ${title}`} className="group/play relative block w-full text-left">
            {picture}
            <span
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center bg-canvas/30 opacity-0 transition-opacity duration-150 group-hover/play:opacity-100 group-focus-visible/play:opacity-100"
            >
              <svg viewBox="0 0 68 48" className="h-auto w-16 md:w-20">
                <path
                  d="M66.5 7.7a8.5 8.5 0 0 0-6-6C55.3.3 34 .3 34 .3s-21.3 0-26.5 1.4a8.5 8.5 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6c5.2 1.4 26.5 1.4 26.5 1.4s21.3 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z"
                  fill="#FF0000"
                />
                <path d="M27.2 34.2 44.9 24 27.2 13.8z" fill="#fff" />
              </svg>
            </span>
            <span aria-hidden="true" className={chip}>
              <PlayIcon size={16} className="size-3 fill-current" />
              {duration}
            </span>
          </button>
        ) : (
          <>
            {picture}
            {duration ? <span className={chip}>{duration}</span> : null}
          </>
        )}
      </figure>
      {playing ? (
        <button
          type="button"
          onClick={() => setPlaying(false)}
          className="mt-2 inline-flex min-h-10 items-center text-body-sm font-semibold text-fg-2 underline underline-offset-4 transition-colors hover:text-fg pointer-coarse:min-h-11"
        >
          썸네일 다시 보기
        </button>
      ) : null}
    </div>
  );
}
