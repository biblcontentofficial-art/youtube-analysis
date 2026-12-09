import { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '비블랩 (bibl lab) - 유튜브 키워드·채널 분석 도구',
    short_name: '비블랩',
    description: '유튜브 키워드 검색·채널 찾기. YouTube 공식 데이터를 한눈에 정리해 보여드립니다.',
    start_url: '/',
    display: 'standalone',
    background_color: '#000000',
    theme_color: '#000000',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
