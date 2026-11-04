import { PricingView } from "@/components/pricing/PricingView";
import { getPricingTiers } from "@/lib/data/pricing";
import { getSettings } from "@/lib/data/settings";
import { isSuperadmin } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

// Same as the game shop: the nav item is superadmin-only, the page itself
// opens read-only for a plain admin. The write is refused again in
// updatePricing and in billiards.replace_pricing_tiers.
export default async function Pricing() {
  const [tiers, settings, superadmin] = await Promise.all([getPricingTiers(), getSettings(), isSuperadmin()]);
  return <PricingView tiers={tiers} settings={settings} canEdit={superadmin} />;
}
