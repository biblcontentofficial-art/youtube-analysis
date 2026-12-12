/**
 * 자료 다운로드 글과 이어진 비블 유튜브 영상(소유자 요청 2026-12-12).
 * 글 본문에 유튜브 주소가 있으면 그 영상을 쓴다. 새 자료는 본문에 주소만 적으면 된다.
 * 아래 표는 본문에 주소가 없는 옛 글용(영상 설명·고정 댓글에서 그 자료를 안내한 영상으로 확인함).
 */
const VIDEO_BY_POST: Record<string, string> = {
  "3d05eaac-0152-40bc-9ac6-d7182cfb3605": "PqO9GMfVOFk", // 클로드 Opus5.5 영상 제작 오픈소스
  "0426b9c9-1565-4ca2-a7c0-41a6163f8f6b": "Bnp0HyZXOAk", // 롱폼 → 쇼츠 자동 제작·업로드 5단계
  "188f6f5f-fbcc-47b8-9fff-b61f48076474": "I-d5E0PxOaI", // 컷편집 자동화 에이전트
  "a52ffa3e-63b4-4e0d-a030-1dee62057037": "p4xCNXtO2Xk", // 클로드 프롬프트 & 브랜드 문서
  "f1eca199-eadd-41f2-a4a3-8d3de561d9aa": "Bnp0HyZXOAk", // 쇼츠 자동제작 및 업로드(MAC)
};

const YT_RE =
  /https?:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:watch\?(?:[^\s#]*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/;

/** 본문에 적힌 첫 유튜브 영상 id */
export function contentVideoId(content: string): string | null {
  return content.match(YT_RE)?.[1] ?? null;
}

export function downloadVideoId(post: { id: string; content: string }): string | null {
  return contentVideoId(post.content) ?? VIDEO_BY_POST[post.id] ?? null;
}

/** 영상 제목(oEmbed, 하루 캐시 · API 할당량을 쓰지 않는다). 못 받으면 null 이고 화면은 제목 없이 그린다 */
export async function getVideoTitle(id: string): Promise<string | null> {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=https://youtu.be/${id}`, {
      next: { revalidate: 86400 },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { title?: unknown };
    return typeof j.title === "string" ? j.title : null;
  } catch {
    return null;
  }
}
