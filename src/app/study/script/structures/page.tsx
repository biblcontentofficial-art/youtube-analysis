/**
 * /study/script/structures 글의 구조 모음(소유자 요청 2026-12-24 '토플, GRE, 하버드 가젯처럼 비문학 글 잘 쓰는 곳의 구조를 시각화된 모양으로').
 * 권한은 원고 스터디와 같다. 자료는 서버에서만 읽는다(src/lib/studyScript.ts getStructures).
 */
import type { Metadata } from "next";
import { getStudyAccess } from "@/lib/studyAccess";
import { getStructures } from "@/lib/studyScript";
import StructureLibraryView from "../../_components/StructureLibraryView";
import { LoginGate, PaidGate } from "../../_components/StudyGate";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "글의 구조 · 비블 스터디" };

export default async function StructuresPage() {
  const { user, canScript } = await getStudyAccess();
  if (!user) return <LoginGate kind="script" />;
  if (!canScript) return <PaidGate />;

  const library = await getStructures();
  if (!library) return <PaidGate />;
  return <StructureLibraryView library={library} />;
}
