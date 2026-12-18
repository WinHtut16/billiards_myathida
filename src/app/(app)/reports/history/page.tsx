import { SessionHistoryPage } from "@/components/reports/SessionHistoryPage";
import { getClosedSessions } from "@/lib/data/sessions";
import { getAllTables } from "@/lib/data/tables";
import { getAdminNameMap } from "@/lib/data/admins";
import { getSettings } from "@/lib/data/settings";
import { getPointRule } from "@/lib/data/pricing";
import { getMenu } from "@/lib/data/menu";
import { isSuperadmin } from "@/lib/auth/guards";
import { resolveRangeBounds, type Range } from "@/lib/reports/range";

export default async function ReportsHistory({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; month?: string; year?: string }>;
}) {
  const { range: rawRange, month: rawMonth, year: rawYear } = await searchParams;
  const range: Range =
    rawRange === "week" || rawRange === "month" || rawRange === "custom" ? rawRange : "day";
  const month = rawMonth ? Number(rawMonth) : undefined;
  const year = rawYear ? Number(rawYear) : undefined;
  const { from, to } = resolveRangeBounds(range, month, year);

  const [sessions, tables, adminNames, settings, superadmin, { items }, pointRule] = await Promise.all([
    getClosedSessions({ from, to }),
    getAllTables(),
    getAdminNameMap(),
    getSettings(),
    isSuperadmin(),
    getMenu(),
    getPointRule(),
  ]);

  return (
    <SessionHistoryPage
      range={range}
      month={month}
      year={year}
      sessions={sessions}
      tables={tables}
      adminNames={adminNames}
      settings={settings}
      items={items}
      isSuperadmin={superadmin}
      pointsReady={pointRule.ok}
      pointRule={pointRule.ok ? pointRule.rule : null}
    />
  );
}
