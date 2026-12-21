import { auth, currentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getSearchUsage } from "@/lib/searchLimit";
import { getChannelUsage } from "@/lib/channelLimit";
import { getAiUsage } from "@/lib/aiLimit";
import { getPayments, getSubscription } from "@/lib/db";
import LogoutButton from "./_components/LogoutButton";
import RecentSearches from "./_components/RecentSearches";
import CancelSubscriptionButton from "./_components/CancelSubscriptionButton";
import DeleteAccountButton from "./_components/DeleteAccountButton";
import ReferralSection from "./_components/ReferralSection";
import MyPageView from "./_components/MyPageView";
import { MyCourseCard, loadMyCourse } from "./_components/MyCourses";
import { TeambiblMembershipCard, loadMyMembership } from "./_components/TeambiblMembership";

export default async function MyPage({
  searchParams,
}: {
  searchParams: { payment?: string };
}) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");

  const user = await currentUser();
  // plan = 기능 요금제(팀비블 멤버면 가장 높은 유료 요금제), sitePlan = profiles.plan 그대로(구독·결제 표시용)
  const plan = (user?.plan as string) || "free";
  const sitePlan = (user?.sitePlan as string) || "free";

  let usage = { used: 0, limit: 3, isMonthly: false, unlimited: false };
  try {
    usage = await getSearchUsage();
  } catch {}

  let chUsage = { used: 0, limit: 1, unlimited: false, isDaily: true };
  try {
    const cu = await getChannelUsage();
    chUsage = { used: cu.used, limit: cu.limit, unlimited: cu.unlimited, isDaily: cu.isDaily };
  } catch {}

  // 영상 기획 초안(B5)·썸네일 공통점 정리(B6) 하루 사용량은 결제 조회와 함께 읽는다.
  // 표시용 조회라 실패하면 줄을 숨긴다(차단은 /api/ai/remix·/api/ai/thumbs 의 reserveAi)
  // 내 강의(팀비블 VOD): 볼 수 있거나 볼 수 있었던 회원만 카드가 생긴다(loadMyCourse 는 실패하면 null)
  // 팀비블 멤버십(월 정기결제, 사이트 요금제와 따로): 멤버십 행이 있는 회원만 카드가 생긴다(loadMyMembership 은 실패하면 null)
  const [payments, subscription, ai, myCourse, myMembership] = await Promise.all([
    getPayments(userId).catch(() => []),
    getSubscription(userId).catch(() => null),
    getAiUsage(userId, plan, ["remix", "thumbs"]).catch(() => null),
    loadMyCourse(),
    loadMyMembership(userId),
  ]);
  const aiUsage = ai?.remix ?? null;
  const thumbsUsage = ai?.thumbs ?? null;

  return (
    <MyPageView
      paymentSuccess={searchParams.payment === "success"}
      user={user}
      plan={plan}
      sitePlan={sitePlan}
      teambibl={!!user?.teambibl}
      usage={usage}
      chUsage={chUsage}
      aiUsage={aiUsage}
      thumbsUsage={thumbsUsage}
      payments={payments}
      subscription={subscription}
      membership={myMembership ? <TeambiblMembershipCard membership={myMembership} /> : undefined}
      courses={myCourse ? <MyCourseCard course={myCourse} /> : undefined}
      referral={<ReferralSection />}
      recentSearches={<RecentSearches />}
      logout={<LogoutButton />}
      renderCancel={(cancelled) => <CancelSubscriptionButton cancelled={cancelled} />}
      renderDelete={(hasSubscription) => <DeleteAccountButton hasSubscription={hasSubscription} />}
    />
  );
}
