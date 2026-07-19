import { Dashboard } from "@/components/dashboard/Dashboard";
import { getActiveTables } from "@/lib/data/tables";
import { getActiveSessions, getClosedSessions } from "@/lib/data/sessions";
import { getSettings } from "@/lib/data/settings";
import { resolveRangeBounds } from "@/lib/reports/range";

export default async function DashboardPage() {
  const { from } = resolveRangeBounds("day");
  const [tables, activeSessions, closedToday, settings] = await Promise.all([
    getActiveTables(),
    getActiveSessions(),
    getClosedSessions({ from }),
    getSettings(),
  ]);

  const todayRevenue = closedToday.reduce((sum, s) => sum + (s.total ?? 0), 0);

  return (
    <Dashboard
      tables={tables}
      activeSessions={activeSessions}
      settings={settings}
      todayRevenue={todayRevenue}
    />
  );
}
