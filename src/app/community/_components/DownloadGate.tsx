"use client";

/** 비로그인 방문자에게 보여 주는 자료 다운로드 안내(소유자 요청 2026-12-12). 자료 제목·내용은 노출하지 않는다 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { buttonClass } from "@/components/ui/button";

export default function DownloadGate({ boardName, count }: { boardName: string | null; count: number }) {
  const pathname = usePathname();
  const next = encodeURIComponent(pathname || "/community");
  return (
    <main className="mx-auto max-w-2xl">
      <section className="rounded-panel border border-line bg-surface p-6 md:p-10">
        <p lang="en" className="text-sm font-black leading-5 tracking-[0.25em] text-silver md:text-base md:leading-6">
          FREE DOWNLOAD
        </p>
        <h1 className="mt-3 text-title text-fg md:text-h3">
          자료 다운로드는
          <br />
          로그인하면 바로 할 수 있습니다
        </h1>
        <p className="mt-4 text-body-sm text-fg-2 md:text-ui">
          회원가입은 무료이고 카카오·구글 계정으로 3초면 끝납니다.
        </p>
        {boardName && count > 0 && (
          <div className="mt-6 flex items-baseline justify-between gap-4 border-y border-line py-4">
            <span className="text-ui font-semibold text-fg">{boardName}</span>
            <span className="tnum shrink-0 text-body-sm text-fg-3">자료 {count}개</span>
          </div>
        )}
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link href={`/sign-in?next=${next}`} className={buttonClass({ variant: "primary", size: "lg" })}>
            무료로 가입하고 자료 받기
          </Link>
          <Link href={`/sign-in?next=${next}`} className={buttonClass({ variant: "secondary", size: "lg" })}>
            이미 회원이신가요? 로그인
          </Link>
        </div>
      </section>
    </main>
  );
}
