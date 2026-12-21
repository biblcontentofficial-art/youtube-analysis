/**
 * /classroom/[slug]/[lessonId] 강의실에서 그 강의를 띄운 화면. lessonId 는 강의 번호(1부터).
 * /classroom/[slug] 와 같은 화면이다(ClassroomPage). 목록에서 강의를 누르면 페이지를 다시 부르지 않고
 * 주소만 이 모양으로 바뀌므로(history), 이 페이지는 새로 열거나 링크로 들어올 때만 서버에서 그린다.
 * 멤버가 아니면 잠김 안내만(없는 강의 번호도 같은 안내라 강의 수가 드러나지 않는다).
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCourse } from "@/lib/courseDb";
import ClassroomPage from "../../_components/ClassroomPage";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string; lessonId: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await getCourse(params.slug);
  return { title: course ? `${course.title} · 강의실` : "강의실" };
}

export default function LessonPage({ params }: Props) {
  if (!/^\d{1,4}$/.test(params.lessonId)) notFound();
  return <ClassroomPage slug={params.slug} lessonNo={Number(params.lessonId)} />;
}
