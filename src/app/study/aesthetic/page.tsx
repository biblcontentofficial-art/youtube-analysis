/**
 * /study/aesthetic 미감 스터디. 팀비블 등급 회원과 운영진만 본다(소유자 요청 2026-12-23, src/lib/studyAccess.ts canAesthetic).
 * 권한이 없으면 자료를 읽지 않고 안내 화면만 그린다. 자료는 서버에서만 다룬다(src/lib/studyAesthetic.ts).
 */
import type { Metadata } from "next";
import { getStudyAccess } from "@/lib/studyAccess";
import { pickByNo } from "@/lib/study";
import { newAestheticNos } from "@/lib/studyNew";
import { getAestheticStudies } from "@/lib/studyAesthetic";
import AestheticStudyView from "../_components/AestheticStudyView";
import { LoginGate, TeamGate } from "../_components/StudyGate";
import { MarkStudySeen } from "../_components/StudyNewBadge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "미감 스터디 · 비블 스터디",
  description: "보는 눈을 기르는 읽을거리와 영상을 매일 골라 정리합니다.",
};

export default async function AestheticStudyPage({ searchParams }: { searchParams: { ep?: string | string[] } }) {
  const { user, canAesthetic } = await getStudyAccess();
  if (!user) return <LoginGate kind="aesthetic" />;
  if (!canAesthetic) return <TeamGate />;

  const studies = await getAestheticStudies();
  const study = pickByNo(studies, searchParams.ep);
  if (!study) {
    return (
      <main id="main" className="mx-auto max-w-wide px-6 py-16 lg:px-8">
        <p className="text-body text-fg-2">자료를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요.</p>
      </main>
    );
  }
  return (
    <>
      {newAestheticNos(studies).includes(study.no) && <MarkStudySeen kind="aesthetic" no={study.no} />}
      <AestheticStudyView study={study} studies={studies} />
    </>
  );
}
