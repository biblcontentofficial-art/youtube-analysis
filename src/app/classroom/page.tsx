/** /classroom: 지금 강의는 팀비블 VOD 하나라 바로 그 목록으로 보낸다 */
import { redirect } from "next/navigation";
import { TEAMBIBL_COURSE_SLUG } from "@/lib/courseDb";

export default function ClassroomIndex() {
  redirect(`/classroom/${TEAMBIBL_COURSE_SLUG}`);
}
