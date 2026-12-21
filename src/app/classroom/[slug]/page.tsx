/**
 * /classroom/[slug] 강의실: 들어오면 바로 플레이어 화면(마지막으로 보던 강의, 완료했으면 그다음, 처음이면 1강).
 * 팀비블 멤버만(소유자 요청 2026-12-21). 멤버가 아니면 잠김 안내만, 로그인 안 했으면 로그인 뒤 이 주소로.
 * 화면·권한은 ClassroomPage(서버) + Classroom(클라이언트)가 /classroom/[slug]/[번호] 와 같이 쓴다.
 */
import type { Metadata } from "next";
import { getCourse } from "@/lib/courseDb";
import ClassroomPage from "../_components/ClassroomPage";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await getCourse(params.slug);
  return { title: course ? `${course.title} · 강의실` : "강의실" };
}

export default function ClassroomCoursePage({ params }: Props) {
  return <ClassroomPage slug={params.slug} lessonNo={null} />;
}
