/**
 * 자료 다운로드 목록(소유자 요청 2026-12-12: /community 는 자료만 내려받는 화면).
 * 자료 하나 = 카드 하나. 파일은 여기서 바로 내려받고, 본문에 적힌 깃허브·노션 주소도 같은 줄 모양으로 꺼내 보여 준다.
 * 왼쪽(휴대폰은 위)에는 그 자료를 다룬 비블 유튜브 영상을 두고 그 자리에서 재생한다(소유자 요청 2026-12-12, src/lib/downloadVideos.ts).
 * 제목을 누르면 사용 방법이 적힌 글(/community/resource/[id])로 간다. 글쓰기·댓글·좋아요는 없다.
 * 운영진에게만 '자료 올리기'·'게시판 관리'가 보인다.
 */
import Link from "next/link";
import { formatFileSize, toPreviewText, type Attachment, type Board, type CommunityPost } from "@/lib/community";
import { buttonClass, cx } from "@/components/ui/button";
import { downloadVideoId, getVideoTitle } from "@/lib/downloadVideos";
import VideoPlayer from "./VideoPlayer";

export interface DownloadItem {
  post: CommunityPost;
  files: Attachment[];
}

const URL_RE = /https?:\/\/[^\s<>"')\]]+/g;

/** 본문에서 자료가 있는 바깥 주소(깃허브 저장소·노션)만 고른다 */
function sourceLinks(content: string): { href: string; name: string; from: string }[] {
  const out = new Map<string, { href: string; name: string; from: string }>();
  for (const raw of content.match(URL_RE) ?? []) {
    const href = raw.replace(/[.,!?;:·]+$/, "");
    let u: URL;
    try {
      u = new URL(href);
    } catch {
      continue;
    }
    if (u.hostname === "github.com") {
      const repo = u.pathname.split("/").filter(Boolean)[1];
      if (repo) out.set(href, { href, name: repo, from: "GitHub" });
    } else if (u.hostname.endsWith("notion.site") || u.hostname.endsWith("notion.so")) {
      out.set(href, { href, name: "노션 문서", from: "Notion" });
    }
  }
  return [...out.values()];
}

/** 카드 요약: 주소와, 주소 바로 위의 짧은 이름표 줄("특강 영상"·"GitHub 링크" 등)을 빼고 줄인다 */
function previewOf(content: string): string {
  const text = content.replace(/(^|\n)[^\n]{1,20}\n+(?=[ \t]*https?:\/\/)/g, "\n").replace(URL_RE, "");
  return toPreviewText(text, 180);
}

function ymd(iso: string): string {
  return new Date(new Date(iso).getTime() + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, ".");
}

const ROW =
  "group flex min-h-16 items-center gap-3 px-5 py-3 transition-colors duration-150 hover:bg-surface-2 md:px-6";
/** 줄 전체가 링크라 버튼은 모양만 낸다 */
const ROW_BUTTON =
  "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control border border-line-strong px-3.5 text-body-sm font-semibold text-fg transition-colors duration-150 group-hover:border-line-hover";

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="size-4 shrink-0" aria-hidden="true">
      <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default async function DownloadList({
  board,
  items,
  isModerator,
}: {
  board: Board | null;
  items: DownloadItem[];
  isModerator: boolean;
}) {
  const videoIds = items.map(({ post }) => downloadVideoId(post));
  const uniqueIds = [...new Set(videoIds.filter((v): v is string => !!v))];
  const titles = new Map(await Promise.all(uniqueIds.map(async (v) => [v, await getVideoTitle(v)] as const)));

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-h3 text-fg md:text-h2">자료 다운로드</h1>
          {board && (
            <p className="mt-2 text-body-sm text-fg-3 md:text-ui">
              {board.name} <span className="tnum font-semibold text-fg-1">{items.length}</span>
            </p>
          )}
        </div>
        {isModerator && board && (
          <div className="flex shrink-0 gap-2">
            <Link href={`/community/write?board=${board.slug}`} className={buttonClass({ variant: "secondary", size: "sm" })}>
              자료 올리기
            </Link>
            <Link href="/community/admin" className={buttonClass({ variant: "ghost", size: "sm" })}>
              게시판 관리
            </Link>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <p className="mt-8 rounded-card border border-line bg-surface p-6 text-ui font-semibold text-fg md:p-8">
          지금은 받을 수 있는 자료가 없습니다
        </p>
      ) : (
        <ul className="mt-8 space-y-4">
          {items.map(({ post, files }, i) => {
            const videoId = videoIds[i];
            const videoTitle = videoId ? titles.get(videoId) ?? null : null;
            const href = `/community/${board?.slug}/${post.id}`;
            const links = sourceLinks(post.content);
            const preview = previewOf(post.content);
            return (
              <li key={post.id} className="overflow-hidden rounded-card border border-line bg-surface">
                <div className={cx("p-5 md:p-6", videoId && "grid gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-6")}>
                  {videoId && (
                    <div className="min-w-0">
                      <VideoPlayer id={videoId} title={videoTitle} />
                      <a
                        href={`https://www.youtube.com/watch?v=${videoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 block text-caption text-fg-3 transition-colors hover:text-fg"
                      >
                        <span className="line-clamp-2">{videoTitle ?? "유튜브에서 보기"}</span>
                        <span className="sr-only">(유튜브에서 보기, 새 창)</span>
                      </a>
                    </div>
                  )}
                  <div className="min-w-0">
                    <h2 className="text-lead font-bold text-fg wrap-anywhere md:text-h4">
                      <Link href={href} className="hover:underline hover:underline-offset-4">
                        {post.title}
                      </Link>
                    </h2>
                    {preview && <p className="mt-2 line-clamp-3 text-body-sm text-fg-2">{preview}</p>}
                    <p className="mt-3 flex items-center gap-2 text-caption text-fg-3">
                      <time dateTime={post.created_at} className="tnum">{ymd(post.created_at)}</time>
                      <span aria-hidden="true">·</span>
                      <Link href={href} className="-my-3 inline-flex h-11 items-center font-semibold text-fg-2 transition-colors hover:text-fg">
                        사용 방법 보기<span className="sr-only">: {post.title}</span>
                      </Link>
                    </p>
                  </div>
                </div>
                {(files.length > 0 || links.length > 0) && (
                  <ul className="divide-y divide-line-soft border-t border-line">
                    {files.map((f) => (
                      <li key={f.id}>
                        <a href={`/api/community/download/${f.id}`} download className={ROW}>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body-sm font-semibold text-fg-1">{f.file_name}</span>
                            <span className="tnum mt-0.5 block text-caption text-fg-3">{formatFileSize(f.file_size)}</span>
                          </span>
                          <span className={ROW_BUTTON}>
                            <DownloadIcon />
                            다운로드
                          </span>
                        </a>
                      </li>
                    ))}
                    {links.map((l) => (
                      <li key={l.href}>
                        <a href={l.href} target="_blank" rel="noopener noreferrer" className={ROW}>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body-sm font-semibold text-fg-1">{l.name}</span>
                            <span className="mt-0.5 block text-caption text-fg-3">{l.from}</span>
                          </span>
                          <span className={ROW_BUTTON}>
                            열기 <span aria-hidden="true">↗</span>
                            <span className="sr-only">(새 창)</span>
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
