/**
 * /payment/teambibl/done 팀비블 멤버십 첫 결제 완료. 멤버십이 열려 있지 않으면 결제 화면으로 돌려보낸다
 * (결제 화면이 '확인 중'·실패 안내를 맡는다). 그림은 DoneView.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { membershipOpensVod } from "@/lib/teambibl";
import { getMembership, latestTeambiblPayment } from "@/lib/teambiblBilling";
import DoneView from "../_components/DoneView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "팀비블 멤버십 시작",
  robots: { index: false, follow: false },
};

export default async function TeambiblDonePage() {
  const { userId } = await auth();
  if (!userId) redirect(`/sign-in?redirect_url=${encodeURIComponent("/payment/teambibl/done")}`);

  const [m, pay] = await Promise.all([getMembership(userId), latestTeambiblPayment(userId).catch(() => null)]);
  if (!m || m.status !== "active" || !membershipOpensVod(m)) redirect("/payment/teambibl");

  return <DoneView m={m} pay={pay} />;
}
