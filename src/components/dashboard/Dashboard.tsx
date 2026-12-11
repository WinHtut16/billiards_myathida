"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { useAutoRefresh } from "@/lib/hooks/useAutoRefresh";
import { computeBill } from "@/lib/billing/computeBill";
import { curveOf, mapSoldPricing, type PricingPoint } from "@/lib/billing/pricing";
import { formatMoney } from "@/lib/format";
import { setTableState, startSession } from "@/app/actions/sessions";
import { NEXT_STATE, TableCard } from "@/components/dashboard/TableCard";
import { RecordSessionModal } from "@/components/dashboard/RecordSessionModal";
import { CounterSaleModal } from "@/components/dashboard/CounterSaleModal";
import { Button } from "@/components/ui/button";
import { ShoppingBag } from "lucide-react";
import type { AppSettings, MenuItem, OrderItem, PoolTable, Session } from "@/lib/types/database";

type ActiveSession = Session & { order_items: OrderItem[] };

export function Dashboard({
  tables,
  activeSessions,
  settings,
  tiers,
  items,
  todayRevenue,
}: {
  tables: PoolTable[];
  activeSessions: ActiveSession[];
  settings: AppSettings;
  tiers: PricingPoint[];
  items: MenuItem[];
  todayRevenue: number;
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  const [startingId, setStartingId] = useState<string | null>(null);
  const [stateBusyId, setStateBusyId] = useState<string | null>(null);
  const [recordFor, setRecordFor] = useState<string | null>(null);
  const [counterOpen, setCounterOpen] = useState(false);

  useAutoRefresh();

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Active sessions always have a table; a counter sale is never active.
  const sessionByTable = new Map(
    activeSessions.filter((s) => s.table_id !== null).map((s) => [s.table_id as string, s])
  );
  const activeCount = tables.filter((t) => sessionByTable.has(t.id)).length;
  const freeCount = tables.length - activeCount;
  const liveCurve = curveOf(tiers);

  function handleStart(tableId: string) {
    setStartingId(tableId);
    startTransition(async () => {
      const result = await startSession(tableId);
      if (result.error) {
        toast.error(result.error);
        setStartingId(null);
        return;
      }
      toast.success(t("toast_started"));
      router.push(`/session/${result.sessionId}`);
    });
  }

  // Server state: the action runs and the refreshed page shows what the
  // database says, rather than flipping a local value and hoping.
  function handleCycleState(table: PoolTable) {
    setStateBusyId(table.id);
    startTransition(async () => {
      const result = await setTableState(table.id, NEXT_STATE[table.state ?? "free"]);
      if (result.error) toast.error(result.error);
      else router.refresh();
      setStateBusyId(null);
    });
  }

  return (
    <div className="max-w-[1120px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex flex-wrap gap-3 items-center mb-5">
        <div className="flex items-center gap-2.5 bg-card border border-border rounded-xl px-4 py-3">
          <span className="text-[26px] font-bold font-mono text-primary">{activeCount}</span>
          <span className="text-[13px] text-muted-foreground leading-tight">{t("dash_active")}</span>
        </div>
        <div className="flex items-center gap-2.5 bg-card border border-border rounded-xl px-4 py-3">
          <span className="text-[26px] font-bold font-mono">{freeCount}</span>
          <span className="text-[13px] text-muted-foreground leading-tight">{t("dash_free")}</span>
        </div>
        <div className="flex-1" />
        <div className="flex items-center gap-2 bg-secondary rounded-xl px-4 py-3">
          <span className="text-[12.5px] text-muted-foreground">{t("dash_today_rev")}</span>
          <span className="text-base font-bold font-mono text-primary">{formatMoney(todayRevenue, lang)}</span>
        </div>
        <Button onClick={() => setCounterOpen(true)} className="h-auto py-3 px-4 w-full sm:w-auto">
          <ShoppingBag size={16} />
          {t("cs_button")}
        </Button>
      </div>

      <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(258px, 1fr))" }}>
        {tables.map((table) => {
          const session = sessionByTable.get(table.id);
          // A running session is estimated off the prices frozen when it
          // started, exactly as checkout will charge it.
          const points = session ? mapSoldPricing(session.sold_pricing)?.points ?? liveCurve : liveCurve;
          const bill = session ? computeBill(session.started_at, now, session.order_items, settings, points) : null;
          const orderCount = session?.order_items.reduce((sum, l) => sum + l.qty, 0) ?? 0;

          return (
            <TableCard
              key={table.id}
              table={table}
              session={session}
              elapsedMs={session ? now - new Date(session.started_at).getTime() : 0}
              estimate={bill ? formatMoney(bill.total, lang) : ""}
              orderCount={orderCount}
              onStart={() => handleStart(table.id)}
              starting={startingId === table.id}
              onOpen={() => router.push(`/session/${session!.id}`)}
              onRecord={() => setRecordFor(table.id)}
              onCycleState={() => handleCycleState(table)}
              stateBusy={stateBusyId === table.id}
            />
          );
        })}
      </div>

      {recordFor && (
        <RecordSessionModal
          key={recordFor}
          open
          onOpenChange={(open) => {
            if (!open) setRecordFor(null);
          }}
          tableId={recordFor}
          tables={tables}
          busyTableIds={new Set(sessionByTable.keys())}
          settings={settings}
          tiers={tiers}
          items={items}
        />
      )}

      {counterOpen && (
        <CounterSaleModal
          open
          onOpenChange={(open) => {
            if (!open) setCounterOpen(false);
          }}
          items={items}
        />
      )}
    </div>
  );
}
