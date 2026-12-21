/**
 * /payment/teambibl 팀비블 멤버십 결제(월 490,000원 정기결제, 소유자 결정 2026-12-21).
 * 로그인 안 했으면 미들웨어가 /sign-in?redirect_url=/payment/teambibl 로 보내고, 로그인 뒤 여기로 돌아온다.
 * 여기서는 로그인·멤버십 상태(loadCheckoutState: active·canceled·pending·표를 못 읽음)를 읽고, 그림은 PaymentView 가 그린다.
 * 새로 결제하면 안 되는 상태는 결제 대신 상태 카드를 보여 주고, 카드 등록 화면·확인 API 도 서버에서 다시 막는다.
 * 사이트 요금제 결제(/payment?plan=)와 따로 돈다.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth, currentUser } from "@/lib/auth";
import { loadCheckoutState } from "@/lib/teambiblBilling";
import PaymentView from "./_components/PaymentView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "팀비블 멤버십 결제",
  robots: { index: false, follow: false },
};

export default async function TeambiblPaymentPage({
  searchParams,
}: {
  searchParams: { error?: string; code?: string; cardpg?: string };
}) {
  const { userId } = await auth();
  if (!userId) redirect(`/sign-in?redirect_url=${encodeURIComponent("/payment/teambibl")}`);

  const [user, state] = await Promise.all([currentUser(), loadCheckoutState(userId)]);

  return (
    <PaymentView
      stateOk={state.ok}
      blocked={state.blocked}
      membership={state.row}
      error={searchParams.error}
      code={searchParams.code}
      cardpg={searchParams.cardpg}
      userId={userId}
      userEmail={user?.email ?? ""}
      userName={user?.firstName ?? ""}
      now={new Date()}
    />
  );
}
