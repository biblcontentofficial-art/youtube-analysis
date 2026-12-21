/**
 * /payment/teambibl/done 팀비블 멤버십 첫 결제 완료. 멤버십이 열려 있지 않으면 결제 화면으로 돌려보낸다.
 * 상태 화면 틀(DESIGN 6.18): 결과 기호 + 제목 + 설명 + 흰 버튼 하나와 보조 버튼.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { buttonClass } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { CheckIcon } from "@/components/ui/icons";
import { TEAMBIBL_MONTHLY_AMOUNT, formatKoDay, membershipOpensVod, won } from "@/lib/teambibl";
import { getMembership } from "@/lib/teambiblBilling";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "팀비블 멤버십 시작",
  robots: { index: false, follow: false },
};

export default async function TeambiblDonePage() {
  const { userId } = await auth();
  if (!userId) redirect(`/sign-in?redirect_url=${encodeURIComponent("/payment/teambibl/done")}`);

  const m = await getMembership(userId);
  if (!m || m.status !== "active" || !membershipOpensVod(m)) redirect("/payment/teambibl");

  return (
    <main className="flex min-h-[60vh] items-center py-16 md:py-24">
      <Container size="reading" className="text-center">
        <CheckIcon size={24} className="mx-auto size-10 text-positive" />
        <h1 className="mt-4 text-h4 text-fg">팀비블 멤버십이 시작됐습니다</h1>
        <p className="tnum mt-3 text-body-sm text-fg-2 md:text-body">
          이번 이용 기간은 {formatKoDay(m.current_period_end)}까지이고, {formatKoDay(m.next_billing_at)}에 {won(m.amount || TEAMBIBL_MONTHLY_AMOUNT)}이 자동 결제됩니다.
        </p>
        <p className="mt-2 text-body-sm text-fg-3">1:1 컨설팅 일정은 따로 연락드립니다. 해지는 마이페이지에서 언제든 할 수 있습니다.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/classroom/teambibl" className={buttonClass()}>
            강의실로 가기
          </Link>
          <Link href="/mypage" className={buttonClass({ variant: "secondary" })}>
            마이페이지
          </Link>
        </div>
      </Container>
    </main>
  );
}
