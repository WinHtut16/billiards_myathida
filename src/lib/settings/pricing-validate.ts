import type { PricingPoint } from "@/lib/billing/pricing";

export type PricingErrorKey =
  | "pricing_sixty_required"
  | "pricing_invalid_duration"
  | "pricing_invalid_price"
  | "pricing_duplicate_duration"
  | "pricing_invalid_rule";

/**
 * Same checks as billiards.replace_pricing_tiers, so Save disables before a
 * round trip. Returns a dictionary key, or null when the card is valid.
 */
export function pricingErrorKey(input: {
  points: PricingPoint[];
  minMinutes: number;
  incrementMinutes: number;
  graceMinutes: number;
}): PricingErrorKey | null {
  const { points } = input;
  if (points.length === 0) return "pricing_sixty_required";
  for (const p of points) {
    if (!Number.isInteger(p.durationMinutes) || p.durationMinutes <= 0) return "pricing_invalid_duration";
    if (!Number.isFinite(p.rate) || p.rate < 0) return "pricing_invalid_price";
  }
  const durations = points.map((p) => p.durationMinutes);
  if (new Set(durations).size !== durations.length) return "pricing_duplicate_duration";
  if (!durations.includes(60)) return "pricing_sixty_required";
  if (
    !Number.isInteger(input.minMinutes) || input.minMinutes < 1 ||
    !Number.isInteger(input.incrementMinutes) || input.incrementMinutes < 1 ||
    !Number.isInteger(input.graceMinutes) || input.graceMinutes < 0
  ) {
    return "pricing_invalid_rule";
  }
  return null;
}

const MESSAGES: Record<PricingErrorKey, string> = {
  pricing_sixty_required: "Pricing needs a 60-minute price — everything else is based on it.",
  pricing_invalid_duration: "Each duration must be a whole number of minutes, more than zero.",
  pricing_invalid_price: "Each price must be zero or more.",
  pricing_duplicate_duration: "Each duration can only be priced once.",
  pricing_invalid_rule: "Minimum and block must be at least 1 minute; grace 0 or more.",
};

/** Server-side English message for the same checks. */
export function pricingError(input: Parameters<typeof pricingErrorKey>[0]): string | null {
  const key = pricingErrorKey(input);
  return key ? MESSAGES[key] : null;
}
