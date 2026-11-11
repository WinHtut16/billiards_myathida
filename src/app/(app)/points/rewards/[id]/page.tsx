import { redirect } from "next/navigation";
import { PointsTabs } from "@/components/points/PointsTabs";
import { RewardForm } from "@/components/points/RewardForm";
import { getReward } from "@/lib/data/points";
import { isSuperadmin } from "@/lib/auth/guards";
import { cleanRouteParam } from "@/lib/route-param";

export const dynamic = "force-dynamic";

/** Edit one reward. Owner only; an unknown or other business's id goes back to the list. */
export default async function EditRewardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await isSuperadmin())) redirect("/points/rewards");
  const reward = await getReward(cleanRouteParam(id));
  if (!reward.ok || !reward.data) redirect("/points/rewards");
  return (
    <div className="max-w-[560px] mx-auto">
      <PointsTabs />
      <RewardForm reward={reward.data} />
    </div>
  );
}
