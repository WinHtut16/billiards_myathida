import { PricingView } from "@/components/pricing/PricingView";
import { PointsRuleCard } from "@/components/pricing/PointsRuleCard";
import { getPointRule, getPricingTiers } from "@/lib/data/pricing";
import { getSettings } from "@/lib/data/settings";
import { isSuperadmin } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

// Same as the game shop: the nav item is superadmin-only, the page itself
// opens read-only for a plain admin. The write is refused again in
// updatePricing / setPointRule and in the database functions behind them.
export default async function Pricing() {
  const [tiers, settings, superadmin, pointRule] = await Promise.all([
    getPricingTiers(),
    getSettings(),
    isSuperadmin(),
    getPointRule(),
  ]);
  return (
    <>
      <PricingView tiers={tiers} settings={settings} canEdit={superadmin} />
      <div className="max-w-[520px] mx-auto mt-4">
        <PointsRuleCard state={pointRule} canEdit={superadmin} />
      </div>
    </>
  );
}
