/** @type {import('next').NextConfig} */

// 미감 스터디가 원문 서버에서 바로 불러오는 기사 대표 사진의 주소(소유자 요청 2026-12-24). 비블 허브 미감/feeds.py 의 매체와 짝이다.
// 비블 허브 미감/sync_site.py 가 이 목록을 읽어, 없는 주소의 사진은 싣지 않는다.
const STUDY_PHOTO_HOSTS = [
  "https://minimalissimo.com",
  "https://leibal.com",
  "https://openhouse-magazine.com",
  "https://www.ignant.com",
  "https://cdn.mos.cms.futurecdn.net",
  "https://s3files.core77.com",
  "https://bpando.org",
  "https://m.itsnicethat.com",
  "https://www.typewolf.com",
  "https://assets.awwwards.com",
  "https://posterhouse.org",
  "https://image-cdn.hypb.st",
  "https://images.adsttc.com",
  "https://design-plus.storage.googleapis.com",
];

const securityHeaders = [
  // 클릭재킹 방지
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  // MIME 타입 스니핑 방지
  { key: "X-Content-Type-Options", value: "nosniff" },
  // 레퍼러 정보 최소 노출
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // HSTS (1년, 서브도메인 포함)
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  // XSS 필터 (구형 브라우저)
  { key: "X-XSS-Protection", value: "1; mode=block" },
  // 불필요한 브라우저 기능 비활성화
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(self)",
  },
  // CSP: YouTube 임베드, Supabase Auth·첨부 매체, 결제 PG, OAuth 프로필 이미지 허용
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://pay.toss.im https://js.tosspayments.com https://cpay.payple.kr https://testcpay.payple.kr https://t1.kakaocdn.net",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      `img-src 'self' data: blob: https://i.ytimg.com https://yt3.ggpht.com https://yt3.googleusercontent.com https://lh3.googleusercontent.com https://k.kakaocdn.net https://*.kakaocdn.net https://*.supabase.co ${STUDY_PHOTO_HOSTS.join(" ")}`,
      "frame-src 'self' https://pay.toss.im https://event.tosspayments.com https://*.tosspayments.com https://cpay.payple.kr https://testcpay.payple.kr https://accounts.google.com https://www.youtube.com https://www.youtube-nocookie.com",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://*.upstash.io https://api.tosspayments.com https://event.tosspayments.com https://*.tosspayments.com https://api.portone.io https://core-api.portone.io",
      // 커뮤니티 첨부 영상은 /api/community/media → Supabase 서명 URL 로 리다이렉트되므로 최종 출처도 허용해야 한다
      "media-src 'self' https://www.youtube.com https://*.supabase.co",
    ].join("; "),
  },
];

const nextConfig = {
  // gzip/br 압축 (Vercel 기본이지만 자체 호스팅에서도 켜지도록 명시)
  compress: true,
  poweredByHeader: false,
  images: {
    // 최신 브라우저에 avif/webp 를 먼저 준다 (원본 대비 30~60% 절감)
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      { protocol: "https", hostname: "i.ytimg.com" },
      { protocol: "https", hostname: "yt3.ggpht.com" },
      { protocol: "https", hostname: "yt3.googleusercontent.com" },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        // public/ 이미지·폰트는 내용이 바뀌면 파일명을 바꾸므로 길게 캐시한다
        source: "/:path*.(png|jpg|jpeg|gif|webp|avif|svg|ico|woff|woff2|ttf|otf)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, stale-while-revalidate=86400" },
        ],
      },
      {
        source: "/sitemap.xml",
        headers: [
          { key: "Cache-Control", value: "public, max-age=3600, s-maxage=86400" },
        ],
      },
      {
        source: "/feed.xml",
        headers: [
          { key: "Cache-Control", value: "public, max-age=3600, s-maxage=3600" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.bibllab.com" }],
        destination: "https://bibllab.com/:path*",
        permanent: true,
      },
      {
        // team-bibl → consulting 경로 변경 (기존 링크·SEO 보호)
        source: "/studio/class/team-bibl",
        destination: "/teambibl",
        permanent: true,
      },
      {
        // 1:1 컨설팅 상세는 /teambibl 로 이전(소유자 요청 2026-12-01). 옛 주소·공유 링크 보호
        source: "/studio/class/consulting",
        destination: "/teambibl",
        permanent: true,
      },
    ];
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "2mb",
    },
  },
};

export default nextConfig;
