/**
 * /study/aesthetic 미감 스터디. 로그인한 회원 누구나 본다(소유자 요청 2026-12-24, 썸네일 스터디와 같다).
 * 로그인하지 않았으면 자료를 읽지 않고 안내 화면만 그린다. 자료는 서버에서만 다룬다(src/lib/studyAesthetic.ts).
 */
import type { Metadata } from "next";
import { getStudyAccess } from "@/lib/studyAccess";
import { pickByNo } from "@/lib/study";
import { newPostNos } from "@/lib/studyNew";
import { getAestheticStudies } from "@/lib/studyAesthetic";
import StudyComments from "../_components/StudyComments";
import AestheticStudyView from "../_components/AestheticStudyView";
import { LoginGate } from "../_components/StudyGate";
import { MarkStudySeen } from "../_components/StudyNewBadge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "미감 스터디 · 비블 스터디",
  description: "썸네일과 촬영에 참고할 만한 기사와 영상을 매주 골라 소개합니다.",
};

export default async function AestheticStudyPage({ searchParams }: { searchParams: { ep?: string | string[] } }) {
  const { user } = await getStudyAccess();
  if (!user) return <LoginGate kind="aesthetic" />;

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
      {newPostNos(studies).includes(study.no) && <MarkStudySeen kind="aesthetic" no={study.no} />}
      <AestheticStudyView
        study={study}
        studies={studies}
        comments={<StudyComments kind="aesthetic" no={study.no} user={user} />}
      />
    </>
  );
}
