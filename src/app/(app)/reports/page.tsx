import { ReportsView } from "@/components/reports/ReportsView";
import { getClosedSessions } from "@/lib/data/sessions";
import { getAllTables } from "@/lib/data/tables";

type Range = "day" | "week" | "month";
const RANGE_HOURS: Record<Range, number> = {
  day: 24,
  week: 7 * 24,
  month: 30 * 24,
};

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { range: rawRange } = await searchParams;
  const range: Range = rawRange === "week" || rawRange === "month" ? rawRange : "day";

  const [sessions, tables] = await Promise.all([getClosedSessions(RANGE_HOURS[range]), getAllTables()]);

  return <ReportsView range={range} sessions={sessions} tables={tables} />;
}
