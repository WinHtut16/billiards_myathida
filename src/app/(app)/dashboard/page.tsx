import { Dashboard } from "@/components/dashboard/Dashboard";
import { getActiveTables } from "@/lib/data/tables";
import { getActiveSessions, getClosedSessions } from "@/lib/data/sessions";
import { getSettings } from "@/lib/data/settings";

export default async function DashboardPage() {
  const [tables, activeSessions, closedToday, settings] = await Promise.all([
    getActiveTables(),
    getActiveSessions(),
    getClosedSessions(24),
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
