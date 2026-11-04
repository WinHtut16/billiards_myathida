import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { mapTierRows, type PricingPoint } from "@/lib/billing/pricing";
import { getSettings } from "@/lib/data/settings";

/**
 * Today's rate card (admin-set points, no origin), sorted by duration.
 *
 * Defensive like getSettings(): until billiards-gaming-parity-migration.sql
 * has run, pricing_tiers does not exist, so this falls back to the single
 * hourly rate as one 60-minute point — the same price the app charged before.
 */
export const getPricingTiers = cache(async (): Promise<PricingPoint[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("pricing_tiers")
    .select("duration_minutes, rate")
    .order("duration_minutes");
  if (error || !data || data.length === 0) {
    if (error) console.warn("[billiards] pricing_tiers unavailable, using hourly rate:", error.code, error.message);
    const settings = await getSettings();
    return [{ durationMinutes: 60, rate: settings.hourly_rate }];
  }
  return mapTierRows(data);
});
