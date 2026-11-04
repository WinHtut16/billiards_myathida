/**
 * The rate card. Port of MyaThida_Game/src/lib/pricing.ts (tierRate, curveOf,
 * mapSoldPricing) so billiards prices exactly the way the game shop does.
 * Mirrors billiards.tier_rate / billiards.pricing_curve in
 * supabase/billiards-gaming-parity-migration.sql — the database is the
 * authority, this is the preview staff see before they charge.
 */

export type PricingPoint = { durationMinutes: number; rate: number };

/** Prices frozen onto a session when it started (sessions.sold_pricing). */
export type SoldPricing = {
  points: PricingPoint[];
  minMinutes: number;
  incrementMinutes: number;
  graceMinutes: number;
};

/** Admin-set points plus the implicit (0,0) origin, sorted ascending. */
export function curveOf(tiers: PricingPoint[]): PricingPoint[] {
  return [{ durationMinutes: 0, rate: 0 }, ...tiers.filter((t) => t.durationMinutes > 0)].sort(
    (a, b) => a.durationMinutes - b.durationMinutes,
  );
}

/** The old one-number price as a curve: a straight line through (60, rate). */
export function hourlyCurve(hourlyRate: number): PricingPoint[] {
  return curveOf([{ durationMinutes: 60, rate: hourlyRate }]);
}

/**
 * Price for `minutes` over points that already include the origin.
 * Between two set durations: a straight line. Past the longest set duration:
 * whole blocks of that duration's price plus whatever the rest costs.
 */
export function tierRate(minutes: number, points: PricingPoint[]): number {
  if (points.length === 0) return 0;
  if (points.length === 1) return points[0].rate;

  const top = points[points.length - 1];
  if (minutes > top.durationMinutes) {
    const k = Math.floor(minutes / top.durationMinutes);
    const remainder = minutes - k * top.durationMinutes;
    return k * top.rate + tierRate(remainder, points);
  }

  let lo = points[0];
  let hi = points[1];
  for (let i = 0; i < points.length - 1; i++) {
    lo = points[i];
    hi = points[i + 1];
    if (minutes <= hi.durationMinutes) break;
  }
  const slope = (hi.rate - lo.rate) / (hi.durationMinutes - lo.durationMinutes);
  return lo.rate + slope * (minutes - lo.durationMinutes);
}

/** Rounded once, to whole kyat, same as the SQL. */
export function priceFor(minutes: number, points: PricingPoint[]): number {
  return Math.round(tierRate(minutes, points));
}

/** pricing_tiers rows to points (no origin). */
export function mapTierRows(rows: { duration_minutes: number; rate: number | string }[]): PricingPoint[] {
  return rows
    .map((r) => ({ durationMinutes: Number(r.duration_minutes), rate: Number(r.rate) }))
    .sort((a, b) => a.durationMinutes - b.durationMinutes);
}

/** snake_case sessions.sold_pricing jsonb to SoldPricing. Null when absent. */
export function mapSoldPricing(json: unknown): SoldPricing | null {
  if (!json || typeof json !== "object") return null;
  const j = json as Record<string, unknown>;
  const points = Array.isArray(j.points)
    ? (j.points as Array<Record<string, unknown>>)
        .map((p) => ({ durationMinutes: Number(p.duration_minutes), rate: Number(p.rate) }))
        .sort((a, b) => a.durationMinutes - b.durationMinutes)
    : [];
  return {
    points,
    minMinutes: Number(j.min_minutes),
    incrementMinutes: Number(j.increment_minutes),
    graceMinutes: Number(j.grace_minutes),
  };
}

/** mm:ss for a running timer; hours appear only once there is an hour to show. */
export function formatElapsed(totalMinutes: number): string {
  const totalSeconds = Math.floor(Math.max(0, totalMinutes) * 60);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const sec = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}
