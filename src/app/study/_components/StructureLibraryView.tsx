/** 글의 구조 모음(유료 회원 전용). 묶음마다 그림 칸을 늘어놓고, 맨 아래에 참고한 곳을 적는다 */
import Link from "next/link";
import type { StructureLibrary } from "@/lib/studyScript";
import StructureCardView from "./StructureCardView";

export default function StructureLibraryView({ library }: { library: StructureLibrary }) {
  return (
    <main id="main" className="mx-auto max-w-wide px-6 pb-24 lg:px-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 pt-8 md:pt-12">
        <h2 className="text-h3 text-fg md:text-h2">글의 구조</h2>
        <Link href="/study/script" className="text-body-sm font-semibold text-fg underline decoration-line-hover underline-offset-4 hover:decoration-accent">
          원고 스터디로 돌아가기
        </Link>
      </div>
      {library.groups.map((g) => (
        <section key={g.id} aria-labelledby={`structure-${g.id}`} className="pt-10 md:pt-14">
          <h3 id={`structure-${g.id}`} className="mb-5 text-title text-fg md:text-h3">
            {g.title}
            <span className="ml-3 text-body-sm font-normal text-fg-3">{g.from}</span>
          </h3>
          <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {g.cards.map((c) => (
              <StructureCardView key={c.name} card={c} />
            ))}
          </ul>
        </section>
      ))}
      <section aria-labelledby="structure-sources" className="mt-14 border-t border-line pt-6 text-body-sm text-fg-3">
        <h3 id="structure-sources" className="font-semibold text-fg-1">
          참고한 곳
        </h3>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          {library.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline decoration-line-hover underline-offset-4 hover:text-fg">
                {s.name}
              </a>
            </li>
          ))}
        </ul>
        <p className="mt-3 break-keep">시험 지문의 구조 이름은 대비 교재에서 쓰는 말입니다. ETS가 정한 이름은 아닙니다. 하버드 가젯과 퀀타의 순서는 2026년 11월과 12월에 나온 기사 11편을 읽고 정리했습니다.</p>
      </section>
    </main>
  );
}
