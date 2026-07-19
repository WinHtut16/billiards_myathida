export type Range = "day" | "week" | "month" | "custom";

const RANGE_HOURS: Record<"week" | "month", number> = {
  week: 7 * 24,
  month: 30 * 24,
};

// Asia/Yangon is a fixed UTC+6:30 with no DST, so "today" can be computed
// without a timezone library.
const YANGON_OFFSET_MINUTES = 6 * 60 + 30;

/**
 * Midnight at the start of the current calendar day in Yangon, as a UTC
 * instant. "Today"'s revenue/report should mean the business day, not a
 * rolling 24h window that still counts last night's sessions at 1am.
 */
export function startOfYangonDay(): Date {
  const yangonNowMs = Date.now() + YANGON_OFFSET_MINUTES * 60000;
  const yangonNow = new Date(yangonNowMs);
  const yangonMidnightMs = Date.UTC(yangonNow.getUTCFullYear(), yangonNow.getUTCMonth(), yangonNow.getUTCDate());
  return new Date(yangonMidnightMs - YANGON_OFFSET_MINUTES * 60000);
}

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
  if (range === "day") {
    return { from: startOfYangonDay().toISOString(), spanDays: 1 };
  }
  const hours = RANGE_HOURS[range];
  return { from: new Date(Date.now() - hours * 3600 * 1000).toISOString(), spanDays: hours / 24 };
}
