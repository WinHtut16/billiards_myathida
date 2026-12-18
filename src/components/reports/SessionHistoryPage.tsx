"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Search, History } from "lucide-react";
import Link from "next/link";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import { SessionDetailModal } from "@/components/reports/SessionDetailModal";
import { MonthYearSelect } from "@/components/reports/MonthYearSelect";
import { isCounterSale, sessionPlaceName } from "@/lib/session/counter";
import { fill } from "@/lib/i18n/fill";
import { pointsAreOn, withinLateWindow, type PointRule } from "@/lib/points";
import type { Range } from "@/lib/reports/range";
import type { AppSettings, MenuItem, OrderItem, PaymentMethod, PoolTable, Session } from "@/lib/types/database";
import type { DictKey } from "@/lib/i18n/dictionary";

type ClosedSession = Session & { order_items: OrderItem[] };

const METHOD_LABEL_KEY: Record<PaymentMethod, DictKey> = {
  cash: "m_cash",
  kbzpay: "m_kbzpay",
  wave: "m_wave",
  other: "m_other",
};

export function SessionHistoryPage({
  range,
  month,
  year,
  sessions,
  tables,
  adminNames,
  settings,
  items,
  isSuperadmin,
  pointsReady,
  pointRule,
}: {
  range: Range;
  month?: number;
  year?: number;
  sessions: ClosedSession[];
  tables: PoolTable[];
  adminNames: Record<string, string>;
  settings: AppSettings;
  items: MenuItem[];
  isSuperadmin?: boolean;
  pointsReady: boolean;
  pointRule: PointRule | null;
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState(sessions);
  const [detailTarget, setDetailTarget] = useState<ClosedSession | null>(null);

  function handleUpdated(updated: Session & { order_items?: OrderItem[] }) {
    setRows((prev) => prev.map((s) => (s.id === updated.id ? { ...s, ...updated } : s)));
    setDetailTarget((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
  }

  const now = new Date();
  const activeMonth = month ?? now.getMonth() + 1;
  const activeYear = year ?? now.getFullYear();

  const tableName = useMemo(() => new Map(tables.map((tb) => [tb.id, tb.name])), [tables]);

  const q = query.toLowerCase();
  const filtered = rows.filter((s) => {
    if (!q) return true;
    const tn = sessionPlaceName(s, tableName, t("cs_title")).toLowerCase();
    const method = s.payment_method ? t(METHOD_LABEL_KEY[s.payment_method]).toLowerCase() : "";
    const opener = (adminNames[s.opened_by] ?? "").toLowerCase();
    return tn.includes(q) || method.includes(q) || opener.includes(q);
  });

  return (
    <div className="max-w-[900px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex items-center gap-2.5 mb-4.5">
        <Link
          href={`/reports?range=${range === "custom" ? `custom&month=${activeMonth}&year=${activeYear}` : range}`}
          className="w-[38px] h-[38px] rounded-[10px] border border-border bg-card inline-flex items-center justify-center flex-none"
        >
          <ChevronLeft size={20} />
        </Link>
        <div className="text-[17px] font-bold flex-1">{t("rep_history_full")}</div>
        <div className="inline-flex bg-muted rounded-[11px] p-1">
          {(["day", "week", "month", "custom"] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() =>
                router.push(
                  r === "custom"
                    ? `/reports/history?range=custom&month=${activeMonth}&year=${activeYear}`
                    : `/reports/history?range=${r}`
                )
              }
              className={cn(
                "border-none rounded-lg px-3.5 py-1.5 text-[13px] font-semibold cursor-pointer",
                range === r ? "bg-card shadow-sm text-foreground" : "bg-transparent text-muted-foreground"
              )}
            >
              {t(`range_${r}` as DictKey)}
            </button>
          ))}
        </div>
        {range === "custom" && (
          <MonthYearSelect
            month={activeMonth}
            year={activeYear}
            onChange={(m, y) => router.push(`/reports/history?range=custom&month=${m}&year=${y}`)}
          />
        )}
      </div>

      <div className="flex items-center gap-1.5 bg-card border border-border rounded-[10px] px-3 py-2.5 mb-3.5">
        <Search size={15} className="text-muted-foreground" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("search_ph")}
          className="border-none bg-transparent outline-none text-[13.5px] w-full"
        />
      </div>

      {filtered.length === 0 && (
        <EmptyState icon={History} message={t("no_sessions")} />
      )}

      {filtered.length > 0 && (
        <div className="bg-card border border-border rounded-[14px] overflow-hidden">
          <div className="flex flex-col">
            {filtered.map((s) => (
              <button
                key={s.id}
                onClick={() => setDetailTarget(s)}
                className="flex items-center gap-3 p-3.5 px-4 border-b border-border last:border-b-0 text-left cursor-pointer hover:bg-muted/50"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-semibold">{sessionPlaceName(s, tableName, t("cs_title"))}</div>
                  <div className="text-[11.5px] text-muted-foreground">
                    {s.paid_at &&
                      new Date(s.paid_at).toLocaleString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                    ·{" "}
                    {isCounterSale(s)
                      ? fill(t("cs_items_count"), { n: s.order_items.reduce((a, l) => a + l.qty, 0) })
                      : `${s.billed_minutes} ${t("min_short")}`}{" "}
                    · {adminNames[s.opened_by] ?? "—"}
                  </div>
                  {/* Only while any admin can still fix it from the receipt. */}
                  {pointsReady && pointsAreOn(pointRule) && !s.customer_id && !s.void_reason && !isCounterSale(s) &&
                    withinLateWindow(s.ended_at ?? s.paid_at) && (
                      <span className="inline-block mt-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-warning-foreground text-warning">
                        {t("pts_none")}
                      </span>
                    )}
                </div>
                {s.void_reason && (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-warning-foreground text-warning flex-none">
                    {t("void_badge")}
                  </span>
                )}
                {!s.void_reason && s.correction_reason && (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-secondary text-primary flex-none">
                    {t("corrected_badge")}
                  </span>
                )}
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground flex-none">
                  {s.payment_method ? t(METHOD_LABEL_KEY[s.payment_method]) : ""}
                </span>
                <span className="text-[13.5px] font-bold font-mono w-[86px] text-right flex-none">
                  {formatMoney(s.total ?? 0, lang)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {detailTarget && (
        <SessionDetailModal
          open={!!detailTarget}
          onOpenChange={(open) => !open && setDetailTarget(null)}
          session={detailTarget}
          tableName={sessionPlaceName(detailTarget, tableName, t("cs_title"))}
          openedByName={adminNames[detailTarget.opened_by] ?? "—"}
          closedByName={detailTarget.closed_by ? adminNames[detailTarget.closed_by] ?? "—" : "—"}
          voidedByName={detailTarget.voided_by ? adminNames[detailTarget.voided_by] ?? "—" : undefined}
          correctedByName={detailTarget.corrected_by ? adminNames[detailTarget.corrected_by] ?? "—" : undefined}
          foodEditedByName={detailTarget.food_edited_by ? adminNames[detailTarget.food_edited_by] ?? "—" : undefined}
          settings={settings}
          items={items}
          isSuperadmin={isSuperadmin}
          pointsReady={pointsReady}
          pointRule={pointRule}
          onVoided={handleUpdated}
          onCorrected={handleUpdated}
        />
      )}
    </div>
  );
}
