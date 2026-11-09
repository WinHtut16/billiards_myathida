import { PointsTabs } from "@/components/points/PointsTabs";
import { RewardsView } from "@/components/points/RewardsView";
import { getRewards } from "@/lib/data/points";
import { isSuperadmin } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

/** Points · Rewards: what customers can redeem their billiards points for. */
export default async function PointsRewardsPage() {
  const [rewards, owner] = await Promise.all([getRewards(), isSuperadmin()]);
  return (
    <div className="max-w-[960px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <PointsTabs />
      {rewards.ok ? (
        <RewardsView rewards={rewards.data} isOwner={owner} />
      ) : (
        <div className="bg-card border border-border rounded-[14px] p-5 text-[13px] text-destructive">{rewards.message}</div>
      )}
    </div>
  );
}
