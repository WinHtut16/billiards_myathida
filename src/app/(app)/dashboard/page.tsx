import { Dashboard } from "@/components/dashboard/Dashboard";
import { getAllTables } from "@/lib/data/tables";
import { getActiveSessions, getRevenueSince } from "@/lib/data/sessions";
import { getSettings } from "@/lib/data/settings";
import { resolveRangeBounds } from "@/lib/reports/range";

export default async function DashboardPage() {
  const { from } = resolveRangeBounds("day");
  const [allTables, activeSessions, todayRevenue, settings] = await Promise.all([
    getAllTables(),
    getActiveSessions(),
    getRevenueSince(from),
    getSettings(),
  ]);

  // A table disabled while its session was still running (or any other
  // orphaned-table edge case) must stay reachable until that session is
  // closed — never just active tables, or it'd vanish off the board.
  const sessionTableIds = new Set(activeSessions.map((s) => s.table_id));
  const tables = allTables.filter((t) => t.is_active || sessionTableIds.has(t.id));

  return (
    <Dashboard
      tables={tables}
      activeSessions={activeSessions}
      settings={settings}
      todayRevenue={todayRevenue}
    />
  );
}
