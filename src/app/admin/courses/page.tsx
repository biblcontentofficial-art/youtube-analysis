/**
 * /admin/courses 강의 수강 관리(관리자만). 이메일로 팀비블 VOD 열기·닫기·기간 연장, 사전 등록(가입 전 이메일) 확인.
 * 월 멤버십 결제 회원은 결제 기간 동안 저절로 열리므로 수강 등록 목록에 없고, 아래 '팀비블 멤버십'(MembershipAdmin)에서
 * 해지·해지 취소·끝나는 날 바꾸기·환불을 한다(teambibl_memberships, src/lib/teambiblBilling.ts).
 */
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/adminAuth";
import { TEAMBIBL_COURSE_SLUG } from "@/lib/courseDb";
import { loadCourseAdminData } from "@/lib/courseAdmin";
import CourseAdmin from "./_components/CourseAdmin";
import MembershipAdmin from "./_components/MembershipAdmin";
import { listMembershipsForAdmin } from "@/lib/teambiblBilling";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "강의 수강 관리 · Admin", robots: { index: false, follow: false } };

export default async function AdminCoursesPage() {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (!isAdmin({ email: user.email, plan: user.plan })) redirect("/");

  const [data, memberships] = await Promise.all([
    loadCourseAdminData(TEAMBIBL_COURSE_SLUG),
    listMembershipsForAdmin().catch(() => null),
  ]);

  return (
    <main className="min-h-screen bg-canvas px-6 py-10 text-fg lg:px-8">
      <div className="mx-auto max-w-wide">
        <Link
          href="/admin"
          className="inline-flex h-11 items-center gap-1.5 text-body-sm font-medium text-fg-3 transition-colors duration-150 hover:text-fg"
        >
          <span aria-hidden="true">←</span> 관리자 대시보드
        </Link>
        <h1 className="mt-2 text-h3 text-fg">강의 수강 관리</h1>
        {data ? (
          <CourseAdmin data={data} />
        ) : (
          <div className="mt-8 rounded-card border border-line bg-surface p-6">
            <p className="text-ui font-semibold text-fg">강의 표를 읽지 못했습니다</p>
            <p className="mt-2 text-body-sm text-fg-3">
              Supabase SQL Editor 에서 supabase/migrations/courses.sql 을 먼저 실행해 주세요. 실행했다면 잠시 뒤 다시 열어 주세요.
            </p>
          </div>
        )}
        <MembershipAdmin memberships={memberships} />
      </div>
    </main>
  );
}
