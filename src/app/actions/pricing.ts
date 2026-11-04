"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireSuperadmin } from "@/lib/auth/guards";
import { pricingError } from "@/lib/settings/pricing-validate";
import type { PricingPoint } from "@/lib/billing/pricing";

export interface ActionResult {
  error?: string;
}

/**
 * Replace the whole rate card in one transaction (billiards.replace_pricing_tiers).
 * Superadmin only, checked here and again in the database. Only future
 * sessions are affected: running and closed sessions keep the prices frozen
 * onto them when they started.
 */
export async function updatePricing(input: {
  points: PricingPoint[];
  minMinutes: number;
  incrementMinutes: number;
  graceMinutes: number;
}): Promise<ActionResult> {
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  const invalid = pricingError(input);
  if (invalid) return { error: invalid };

  const supabase = await createClient();
  const { error } = await supabase.rpc("replace_pricing_tiers", {
    p_points: input.points.map((p) => ({ duration_minutes: p.durationMinutes, rate: p.rate })),
    p_min_minutes: input.minMinutes,
    p_increment_minutes: input.incrementMinutes,
    p_grace_minutes: input.graceMinutes,
  });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") {
      return {
        error: "This needs the latest database update (billiards-gaming-parity-migration.sql). Ask the owner to run it.",
      };
    }
    return { error: error.message };
  }

  revalidatePath("/pricing");
  revalidatePath("/dashboard");
  return {};
}
