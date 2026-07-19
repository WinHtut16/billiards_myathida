export type Range = "day" | "week" | "month" | "custom";

const RANGE_HOURS: Record<"day" | "week" | "month", number> = {
  day: 24,
  week: 7 * 24,
  month: 30 * 24,
};

/** Resolves a range selector (+ optional month/year for "custom") into {from, to} ISO bounds. Omitting both means all-time. */
export function resolveRangeBounds(
  range: Range,
  month?: number,
  year?: number
): { from?: string; to?: string; spanDays: number } {
  if (range === "custom") {
    const now = new Date();
    const y = year ?? now.getFullYear();
    const m = month ?? now.getMonth() + 1;
    const from = new Date(y, m - 1, 1);
    const to = new Date(m === 12 ? y + 1 : y, m === 12 ? 0 : m, 1);
    return { from: from.toISOString(), to: to.toISOString(), spanDays: 31 };
  }
  const hours = RANGE_HOURS[range];
  return { from: new Date(Date.now() - hours * 3600 * 1000).toISOString(), spanDays: hours / 24 };
}
