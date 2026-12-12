"use client";

/**
 * 유튜브 영상 썸네일 → 누르면 그 자리에서 재생. 누르기 전에는 유튜브 플레이어를 받지 않아 목록이 가볍다.
 */
import { useState } from "react";

export default function VideoPlayer({ id, title }: { id: string; title: string | null }) {
  const [playing, setPlaying] = useState(false);
  const [src, setSrc] = useState(`https://i.ytimg.com/vi/${id}/hq720.jpg`);
  const name = title ?? "비블 유튜브 영상";

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-card border border-line bg-surface-2">
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
          title={name}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="absolute inset-0 size-full"
        />
      ) : (
        <button type="button" onClick={() => setPlaying(true)} aria-label={`영상 재생: ${name}`} className="group/play absolute inset-0 size-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setSrc(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`)}
            className="size-full object-cover"
          />
          <span className="absolute inset-0 flex items-center justify-center bg-canvas/10 transition-colors duration-150 group-hover/play:bg-canvas/30">
            <svg viewBox="0 0 68 48" className="h-auto w-14 drop-shadow-lg" aria-hidden="true">
              <path d="M66.5 7.7a8.5 8.5 0 0 0-6-6C55.3.3 34 .3 34 .3s-21.3 0-26.5 1.4a8.5 8.5 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6c5.2 1.4 26.5 1.4 26.5 1.4s21.3 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z" fill="#FF0000" />
              <path d="M27.2 34.2 44.9 24 27.2 13.8z" fill="#fff" />
            </svg>
          </span>
        </button>
      )}
    </div>
  );
}
