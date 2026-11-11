import { redirect } from "next/navigation";
import { PointsTabs } from "@/components/points/PointsTabs";
import { RewardForm } from "@/components/points/RewardForm";
import { isSuperadmin } from "@/lib/auth/guards";

/** Owner only. The database refuses anyone else; this just avoids a dead form. */
export default async function NewRewardPage() {
  if (!(await isSuperadmin())) redirect("/points/rewards");
  return (
    <div className="max-w-[560px] mx-auto">
      <PointsTabs />
      <RewardForm reward={null} />
    </div>
  );
}
