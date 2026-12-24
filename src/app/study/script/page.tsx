/**
 * /study/script 원고 스터디. 유료 요금제 회원 · 팀비블 수강생 · 운영진만 본다(소유자 요청 2026-12-09, src/lib/studyAccess.ts).
 * 권한이 없으면 자료를 읽지 않고 안내 화면만 그린다. 자료는 서버에서만 다룬다(src/lib/studyScript.ts).
 */
import type { Metadata } from "next";
import { getStudyAccess } from "@/lib/studyAccess";
import { getEpisodes, pickByNo } from "@/lib/study";
import { newPostNos } from "@/lib/studyNew";
import { getScriptStudies } from "@/lib/studyScript";
import StudyComments from "../_components/StudyComments";
import ScriptStudyView from "../_components/ScriptStudyView";
import { LoginGate, PaidGate } from "../_components/StudyGate";
import { MarkStudySeen } from "../_components/StudyNewBadge";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "원고 스터디 · 비블 스터디" };

export default async function ScriptStudyPage({ searchParams }: { searchParams: { ep?: string | string[] } }) {
  const { user, canScript } = await getStudyAccess();
  if (!user) return <LoginGate kind="script" />;
  if (!canScript) return <PaidGate />;

  const studies = await getScriptStudies();
  const study = pickByNo(studies, searchParams.ep);
  if (!study) return <PaidGate />;

  const images = new Map(getEpisodes().map((e) => [e.no, e.image]));
  return (
    <>
      {newPostNos([study]).length > 0 && <MarkStudySeen kind="script" no={study.no} />}
      <ScriptStudyView
        study={study}
        image={images.get(study.no)}
        list={studies.map((s) => ({
          no: s.no,
          date: s.date,
          title: s.name,
          sub: s.video.title,
          image: images.get(s.no),
        }))}
        comments={<StudyComments kind="script" no={study.no} user={user} />}
      />
    </>
  );
}
