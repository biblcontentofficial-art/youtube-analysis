/**
 * 로그인 뒤 돌아갈 주소(?redirect_url= · ?next=)를 같은 사이트 경로로만 받는다(서버·클라이언트 공용).
 * '/payment/teambibl' 처럼 '/' 로 시작하는 경로만 통과. '//evil.com'·'/\evil.com'·'https://…'·'@evil.com' 같은
 * 다른 사이트로 빠지는 값, 줄바꿈·제어 문자는 버리고 기본값을 쓴다.
 */
export function safeNextPath(raw: string | null | undefined, fallback = "/search"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const v = raw.trim();
  if (v.length > 512) return fallback;
  if (!v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(v)) return fallback;
  try {
    const u = new URL(v, "https://bibllab.com");
    if (u.origin !== "https://bibllab.com") return fallback;
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return fallback;
  }
}
