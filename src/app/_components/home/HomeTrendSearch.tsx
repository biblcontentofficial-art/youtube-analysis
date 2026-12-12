import Link from "next/link";
import { SearchIcon } from "@/components/ui/icons";
import HomeResultPreview from "./HomeResultPreview";

/**
 * 홈 맨 아래 #trend-search(소유자 요청 2026-12-12: 서비스 첫 줄에서 홈 맨 끝으로 옮김).
 * 유튜브 트렌드 서치 큰 카드: 위는 /trend-search 첫 화면 축소판(제목 · 검색창 모양 링크 · 예시 · 결과 미리보기 표),
 * 아래는 다른 카드와 같은 글 영역(제목 · 설명 · 무료 · 더 보기). 홈에서는 검색하지 않고 검색창을 누르면 /trend-search 로 간다.
 * 안에 링크가 여러 개라 카드 전체 링크(::after)를 쓰지 않는다.
 */
export default function HomeTrendSearch() {
  const EXAMPLES = ["캠핑", "영어 공부", "주식 투자", "다이어트", "여행 브이로그"];
  return (
    <section id="trend-search" aria-labelledby="trend-search-title" className="mt-16 border-t border-line md:mt-24">
      <div className="mx-auto max-w-wide px-6 pt-16 md:pb-8 md:pt-24 lg:px-8">
        <article data-animate="rise" className="overflow-hidden rounded-panel border border-line bg-surface">
          <div className="border-b border-line p-5 sm:p-6 lg:p-8">
            <h2 id="trend-search-title" className="text-h4 font-extrabold md:text-h3">
              <span className="text-fg-3">키워드 하나로 </span>
              <span className="whitespace-nowrap">유튜브 트렌드</span>
              <span className="text-fg-3">를 파악하세요</span>
            </h2>
            <Link
              href="/trend-search"
              className="group/search mt-5 flex h-14 max-w-2xl items-center gap-3 rounded-control border border-line-strong bg-canvas pl-4 pr-1.5 transition-colors duration-150 hover:border-line-hover"
            >
              <SearchIcon className="text-fg-3" />
              <span className="min-w-0 flex-1 truncate text-ui text-fg-3">분석할 키워드를 입력하세요</span>
              <span className="inline-flex h-11 shrink-0 items-center rounded-control bg-accent px-4 text-ui font-semibold text-accent-ink transition-colors duration-150 group-hover/search:bg-accent-hover">
                분석 시작
              </span>
              <span className="sr-only">유튜브 트렌드 서치에서 검색하기</span>
            </Link>
            <p aria-hidden="true" className="mt-3 flex flex-wrap items-center gap-1.5 text-caption text-fg-3">
              <span className="mr-1">예시</span>
              {EXAMPLES.map((k) => (
                <span key={k} className="inline-flex h-8 items-center rounded-control border border-line px-2.5 text-fg-2">{k}</span>
              ))}
            </p>
            <HomeResultPreview className="mt-6" linkHref="/trend-search" />
          </div>
          <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-end lg:justify-between lg:gap-10 lg:p-8">
            <div className="min-w-0">
              <h3 className="text-title">
                <Link href="/trend-search" className="hover:underline hover:underline-offset-4">유튜브 트렌드 서치</Link>
              </h3>
              <p className="mt-2.5 text-ui text-fg-2 lg:text-body">{`키워드⁠·⁠채널⁠·⁠데이터 분석 도구를 한곳에서 사용하세요. 영상 찾기⁠·⁠채널 찾기⁠·⁠채널 분석⁠·⁠브레이크아웃.`}</p>
            </div>
            <div className="shrink-0 border-t border-line pt-4 lg:min-w-[280px]">
              <p className="tnum text-h4 font-extrabold">무료</p>
              <p className="tnum mt-1 text-caption text-fg-3">
                <span className="whitespace-nowrap">영상 검색 하루 2회</span> · <span className="whitespace-nowrap">유료 월 19,000원부터</span>
              </p>
              <Link href="/trend-search" className="group mt-4 inline-flex items-center gap-1.5 text-ui font-semibold hover:text-fg-2">
                검색해 보기 <span aria-hidden="true" className="transition-transform duration-150 group-hover:translate-x-0.5">→</span>
              </Link>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
