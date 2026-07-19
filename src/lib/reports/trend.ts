type Granularity = "day" | "week" | "month";

export interface TrendBucket {
  label: string;
  revenue: number;
}

export interface HourBucket {
  hour: number;
  revenue: number;
}

function granularityFor(spanDays: number): Granularity {
  if (spanDays <= 60) return "day";
  if (spanDays <= 400) return "week";
  return "month";
}

function startOfWeek(d: Date): Date {
  const diff = (d.getDay() + 6) % 7; // days since Monday
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - diff);
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function bucketKey(d: Date, granularity: Granularity): string {
  if (granularity === "month") return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  if (granularity === "week") {
    const s = startOfWeek(d);
    return `${s.getFullYear()}-${pad(s.getMonth() + 1)}-${pad(s.getDate())}`;
  }
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatLabel(key: string, granularity: Granularity): string {
  const parts = key.split("-").map(Number);
  if (granularity === "month") {
    const [y, m] = parts;
    return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
  }
  const [y, m, d] = parts;
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

/**
 * Buckets sessions by paid date, choosing day/week/month granularity from
 * the span so one chart stays readable whether it's showing a week or a
 * year of history. Uses local Date components (not UTC) so late-night
 * sessions land in the local business day they belong to.
 */
export function bucketByDate(sessions: { paid_at: string | null; total: number | null }[], spanDays: number): TrendBucket[] {
  const granularity = granularityFor(Math.max(1, spanDays));
  const totals = new Map<string, number>();
  for (const s of sessions) {
    if (!s.paid_at) continue;
    const key = bucketKey(new Date(s.paid_at), granularity);
    totals.set(key, (totals.get(key) ?? 0) + (s.total ?? 0));
  }
  return Array.from(totals.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, revenue]) => ({ label: formatLabel(key, granularity), revenue }));
}

/** Buckets sessions by local hour-of-day (0-23) they started in — for spotting peak hours. */
export function bucketByHour(sessions: { started_at: string; total: number | null }[]): HourBucket[] {
  const totals = Array.from({ length: 24 }, () => 0);
  for (const s of sessions) {
    const hour = new Date(s.started_at).getHours();
    totals[hour] += s.total ?? 0;
  }
  return totals.map((revenue, hour) => ({ hour, revenue }));
}
