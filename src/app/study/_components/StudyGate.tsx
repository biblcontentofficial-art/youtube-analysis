/**
 * 스터디 입장 안내. 자료는 한 줄도 넘겨받지 않는다(권한이 없는 사람에게 내용이 나가지 않게).
 * LoginGate = 로그인 안 한 방문자, PaidGate = 로그인했지만 원고 스터디 권한이 없는 회원.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";

const LABEL = "text-sm font-black leading-5 tracking-[0.25em] text-silver md:text-base md:leading-6";

function GateShell({ label, title, children }: { label: string; title: ReactNode; children: ReactNode }) {
  return (
    <main id="main" className="mx-auto max-w-wide px-6 py-10 md:py-14 lg:px-8">
      <section className="mx-auto max-w-2xl rounded-panel border border-line bg-surface p-6 md:p-10">
        <p lang="en" className={LABEL}>
          {label}
        </p>
        <h2 className="mt-3 text-title text-fg md:text-h3">{title}</h2>
        {children}
      </section>
    </main>
  );
}

const POINTS: Record<"thumb" | "script", string[]> = {
  thumb: [
    "매주 한 편, 구독자보다 조회수가 훨씬 많이 나온 썸네일의 문구 구조",
    "내 주제를 누르면 그 구조로 쓴 썸네일 문구와 제목 예시",
    "지난 회차 전체",
  ],
  script: [
    "영상이 처음부터 끝까지 어떤 순서로 흘러가는지 구간별 정리",
    "끝까지 보게 만드는 장치",
    "내 대본에 그대로 옮겨 쓰는 틀",
  ],
};

function PointList({ kind }: { kind: "thumb" | "script" }) {
  return (
    <ul className="mt-6 divide-y divide-line border-y border-line">
      {POINTS[kind].map((t) => (
        <li key={t} className="py-3 text-body-sm text-fg-2">
          {t}
        </li>
      ))}
    </ul>
  );
}

export function LoginGate({ kind }: { kind: "thumb" | "script" }) {
  const next = encodeURIComponent(kind === "script" ? "/study/script" : "/study");
  return (
    <GateShell
      label="MEMBERS ONLY"
      title={
        <>
          <span className="block">{kind === "script" ? "원고 스터디는" : "썸네일 스터디는"}</span>
          <span className="block">로그인하면 볼 수 있습니다</span>
        </>
      }
    >
      <p className="mt-4 text-body-sm text-fg-2 md:text-ui">
        {kind === "script"
          ? "원고 스터디는 유료 회원에게 열려 있습니다. 먼저 로그인해 주세요."
          : "회원가입은 무료이고 카카오·구글 계정으로 바로 끝납니다. 로그인하면 모든 회차를 볼 수 있습니다."}
      </p>
      <PointList kind={kind} />
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link href={`/sign-in?next=${next}`} className={buttonClass({ variant: "primary", size: "lg" })}>
          {kind === "script" ? "로그인하기" : "무료로 가입하고 보기"}
        </Link>
        {kind === "script" ? (
          <Link href="/pricing" className={buttonClass({ variant: "secondary", size: "lg" })}>
            요금제 보기
          </Link>
        ) : (
          <Link href={`/sign-in?next=${next}`} className={buttonClass({ variant: "secondary", size: "lg" })}>
            이미 회원이신가요? 로그인
          </Link>
        )}
      </div>
    </GateShell>
  );
}

export function PaidGate() {
  return (
    <GateShell
      label="PAID MEMBERS"
      title={
        <>
          <span className="block">원고 스터디는</span>
          <span className="block">유료 회원만 볼 수 있습니다</span>
        </>
      }
    >
      <p className="mt-4 text-body-sm text-fg-2 md:text-ui">
        유료 요금제를 쓰는 회원과 팀비블 수강생에게 열려 있습니다. 썸네일 스터디는 지금 계정으로 계속 볼 수 있습니다.
      </p>
      <PointList kind="script" />
      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link href="/pricing" className={buttonClass({ variant: "primary", size: "lg" })}>
          요금제 보기
        </Link>
        <Link href="/study" className={buttonClass({ variant: "secondary", size: "lg" })}>
          썸네일 스터디 보기
        </Link>
      </div>
    </GateShell>
  );
}
