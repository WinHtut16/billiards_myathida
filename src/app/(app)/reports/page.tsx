import { ReportsView } from "@/components/reports/ReportsView";
import { getClosedSessions, getAllTimeSummary } from "@/lib/data/sessions";
import { getAllTables } from "@/lib/data/tables";
import { isSuperadmin } from "@/lib/auth/guards";
import { resolveRangeBounds, type Range } from "@/lib/reports/range";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; month?: string; year?: string }>;
}) {
  const { range: rawRange, month: rawMonth, year: rawYear } = await searchParams;
  const range: Range =
    rawRange === "week" || rawRange === "month" || rawRange === "custom" ? rawRange : "day";
  const month = rawMonth ? Number(rawMonth) : undefined;
  const year = rawYear ? Number(rawYear) : undefined;

  const { from, to, spanDays } = resolveRangeBounds(range, month, year);

  const [sessions, tables, allTime, superadmin] = await Promise.all([
    getClosedSessions({ from, to }),
    getAllTables(),
    getAllTimeSummary(),
    isSuperadmin(),
  ]);

  return (
    <ReportsView
      range={range}
      month={month}
      year={year}
      spanDays={spanDays}
      sessions={sessions}
      tables={tables}
      allTime={allTime}
      isSuperadmin={superadmin}
    />
  );
}
