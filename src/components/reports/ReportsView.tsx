"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, Settings2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { bucketByDate, bucketByHour } from "@/lib/reports/trend";
import { isCounterSale, sessionPlaceName } from "@/lib/session/counter";
import { fill } from "@/lib/i18n/fill";
import { MonthYearSelect } from "@/components/reports/MonthYearSelect";
import { ChartTooltip } from "@/components/reports/ChartTooltip";
import { Skeleton } from "@/components/ui/skeleton";
import type { Range } from "@/lib/reports/range";
import type { AllTimeSummary } from "@/lib/data/sessions";
import type { OrderItem, PaymentMethod, PoolTable, Session } from "@/lib/types/database";
import type { DictKey } from "@/lib/i18n/dictionary";

type ClosedSession = Session & { order_items: OrderItem[] };

const METHOD_LABEL_KEY: Record<PaymentMethod, DictKey> = {
  cash: "m_cash",
  kbzpay: "m_kbzpay",
  wave: "m_wave",
  other: "m_other",
};

// Stepped near the CueX navy and gold (KBZPay blue and Wave yellow also match
// the wallets' own colours) to pass the dataviz skill's categorical
// validator (validate_palette.js) as a 4-way set — the raw --chart-1..5
// tokens fail chroma/lightness bands at that size. Amounts are always
// direct-labeled regardless, since n=4 makes that mandatory either way.
const PM_COLORS: Record<PaymentMethod, string> = {
  cash: "#14927f",
  kbzpay: "#3d62b3",
  wave: "#b98f2e",
  other: "#7a4fa3",
};

const PRIMARY = "var(--chart-1)";
const GRID = "var(--border)";
const TICK = "var(--muted-foreground)";
const CURSOR = { fill: "var(--primary)", fillOpacity: 0.06 };

export function ReportsView({
  range,
  month,
  year,
  spanDays,
  sessions,
  tables,
  allTime,
  isSuperadmin,
}: {
  range: Range;
  month?: number;
  year?: number;
  spanDays: number;
  sessions: ClosedSession[];
  tables: PoolTable[];
  allTime: AllTimeSummary;
  isSuperadmin: boolean;
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [isPending, startTransition] = useTransition();

  const now = new Date();
  const activeMonth = month ?? now.getMonth() + 1;
  const activeYear = year ?? now.getFullYear();

  const tableName = useMemo(() => new Map(tables.map((tb) => [tb.id, tb.name])), [tables]);

  const totalRev = sessions.reduce((a, s) => a + (s.total ?? 0), 0);
  const timeRev = sessions.reduce((a, s) => a + (s.time_charge ?? 0), 0);
  const fbRev = sessions.reduce((a, s) => a + (s.food_total ?? 0), 0);
  // Counter sales (no table) count toward revenue but not toward the session
  // count or the average per session (client decision): small snack sales
  // would otherwise pull the average down.
  const tableSessions = sessions.filter((s) => !isCounterSale(s));
  const counterCount = sessions.length - tableSessions.length;
  const tableRev = tableSessions.reduce((a, s) => a + (s.total ?? 0), 0);
  const avg = tableSessions.length ? Math.round(tableRev / tableSessions.length) : 0;
  const timePct = totalRev ? Math.round((timeRev / totalRev) * 100) : 0;
  const fbPct = totalRev ? Math.round((fbRev / totalRev) * 100) : 0;

  const waivedMinutes = sessions.reduce((a, s) => a + (s.waived_minutes ?? 0), 0);
  const waivedCount = sessions.filter((s) => (s.waived_minutes ?? 0) > 0).length;

  const trendData = useMemo(() => bucketByDate(sessions, spanDays), [sessions, spanDays]);
  const hourData = useMemo(
    () => bucketByHour(sessions).map((b) => ({ ...b, label: `${b.hour}:00` })),
    [sessions]
  );

  const paymentTotals = useMemo(() => {
    const totals: Record<PaymentMethod, number> = { cash: 0, kbzpay: 0, wave: 0, other: 0 };
    for (const s of sessions) {
      if (s.payment_method) totals[s.payment_method] += s.total ?? 0;
    }
    return totals;
  }, [sessions]);
  const paymentChartData = [{ name: "total", ...paymentTotals }];
  const paymentGrandTotal = Object.values(paymentTotals).reduce((a, b) => a + b, 0);

  const utilMap = new Map<string, { min: number; rev: number }>();
  for (const s of tableSessions) {
    if (s.table_id === null) continue;
    const entry = utilMap.get(s.table_id) ?? { min: 0, rev: 0 };
    entry.min += s.billed_minutes ?? 0;
    entry.rev += s.total ?? 0;
    utilMap.set(s.table_id, entry);
  }
  const maxMin = Math.max(1, ...Array.from(utilMap.values()).map((u) => u.min));
  const utilization = tables
    .filter((tb) => tb.is_active)
    .map((tb) => {
      const u = utilMap.get(tb.id) ?? { min: 0, rev: 0 };
      return { name: tb.name, hours: (u.min / 60).toFixed(1), rev: u.rev, pct: Math.round((u.min / maxMin) * 100) };
    });

  const itemMap = new Map<string, { name_en: string; name_my: string; qty: number; rev: number }>();
  for (const s of sessions) {
    for (const l of s.order_items) {
      const entry = itemMap.get(l.menu_item_id) ?? { name_en: l.name_en, name_my: l.name_my, qty: 0, rev: 0 };
      entry.qty += l.qty;
      entry.rev += l.line_total;
      itemMap.set(l.menu_item_id, entry);
    }
  }
  const topItems = Array.from(itemMap.values())
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 6)
    .map((ti) => ({ label: lang === "en" ? ti.name_en : ti.name_my, qty: ti.qty, rev: ti.rev }));

  const q = query.toLowerCase();
  const history = sessions
    .filter((s) => {
      if (!q) return true;
      const tn = sessionPlaceName(s, tableName, t("cs_title")).toLowerCase();
      const method = s.payment_method ? t(METHOD_LABEL_KEY[s.payment_method]).toLowerCase() : "";
      return tn.includes(q) || method.includes(q);
    })
    .slice(0, 40);

  function pushRange(r: Range) {
    startTransition(() => {
      router.push(r === "custom" ? `/reports?range=custom&month=${activeMonth}&year=${activeYear}` : `/reports?range=${r}`);
    });
  }

  function pushMonthYear(m: number, y: number) {
    startTransition(() => {
      router.push(`/reports?range=custom&month=${m}&year=${y}`);
    });
  }

  return (
    <div className="max-w-[1080px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex flex-wrap items-center gap-2.5 mb-4.5">
        <div className="inline-flex bg-muted rounded-[11px] p-1">
          {(["day", "week", "month", "custom"] as Range[]).map((r) => (
            <button
              key={r}
              onClick={() => pushRange(r)}
              className={cn(
                "border-none rounded-lg px-4 py-2 text-[13px] font-semibold cursor-pointer",
                range === r ? "bg-card shadow-sm text-foreground" : "bg-transparent text-muted-foreground"
              )}
            >
              {t(`range_${r}` as DictKey)}
            </button>
          ))}
        </div>
        {range === "custom" && (
          <MonthYearSelect month={activeMonth} year={activeYear} onChange={pushMonthYear} />
        )}
        <div className="flex-1" />
        {isSuperadmin && (
          <Link
            href="/reports/manage-history"
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground hover:text-foreground"
          >
            <Settings2 size={15} />
            {t("rep_manage_history")}
          </Link>
        )}
      </div>

      <div className="mb-4">
        <div className="text-[12.5px] font-semibold text-muted-foreground mb-2">{t("rep_alltime")}</div>
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
          <div className="rounded-[14px] p-4 px-4.5 text-white" style={{ background: "var(--brand-deep)" }}>
            <div className="text-[12.5px] text-white/65">{t("rep_total_rev")}</div>
            <div className="text-[26px] font-bold font-mono mt-1">{formatMoney(allTime.revenue, lang)}</div>
          </div>
          <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
            <div className="text-[12.5px] text-muted-foreground">{t("rep_sessions")}</div>
            <div className="text-[26px] font-bold font-mono mt-1">{allTime.sessions}</div>
          </div>
          {allTime.counterSales > 0 && (
            <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
              <div className="text-[12.5px] text-muted-foreground">{t("rep_counter_sales")}</div>
              <div className="text-[26px] font-bold font-mono mt-1">{allTime.counterSales}</div>
            </div>
          )}
          <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
            <div className="text-[12.5px] text-muted-foreground">{t("rep_avg")}</div>
            <div className="text-[26px] font-bold font-mono mt-1">{formatMoney(allTime.avgPerSession, lang)}</div>
          </div>
        </div>
      </div>

      {isPending ? (
        <PeriodSkeleton />
      ) : (
      <>
      <div className="mb-2">
        <div className="text-[12.5px] font-semibold text-muted-foreground mb-2">{t("rep_this_period")}</div>
        <div className="grid gap-3 mb-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
          <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
            <div className="text-[12.5px] text-muted-foreground">{t("rep_total_rev")}</div>
            <div className="text-[22px] font-bold font-mono mt-1">{formatMoney(totalRev, lang)}</div>
          </div>
          <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
            <div className="text-[12.5px] text-muted-foreground">{t("rep_sessions")}</div>
            <div className="text-[22px] font-bold font-mono mt-1">{tableSessions.length}</div>
          </div>
          {counterCount > 0 && (
            <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
              <div className="text-[12.5px] text-muted-foreground">{t("rep_counter_sales")}</div>
              <div className="text-[22px] font-bold font-mono mt-1">{counterCount}</div>
            </div>
          )}
          <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
            <div className="text-[12.5px] text-muted-foreground">{t("rep_avg")}</div>
            <div className="text-[22px] font-bold font-mono mt-1">{formatMoney(avg, lang)}</div>
          </div>
          <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
            <div className="text-[12.5px] text-muted-foreground">{t("rep_fb_rev")}</div>
            <div className="text-[22px] font-bold font-mono mt-1">{formatMoney(fbRev, lang)}</div>
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-[14px] p-4.5 mb-4">
        <div className="text-sm font-bold mb-3.5">{t("rep_trend")}</div>
        {trendData.length > 0 ? (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={trendData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: TICK }} axisLine={false} tickLine={false} />
              <YAxis hide />
              <Tooltip content={<ChartTooltip lang={lang} />} cursor={CURSOR} />
              <Bar dataKey="revenue" name={t("grand_total")} fill={PRIMARY} radius={[4, 4, 0, 0]} maxBarSize={28} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="text-center text-muted-foreground text-[13px] py-10">{t("no_sessions")}</div>
        )}
      </div>

      <div className="bg-card border border-border rounded-[14px] p-4.5 mb-4">
        <div className="text-sm font-bold mb-3.5">{t("rep_peak_hours")}</div>
        {sessions.length > 0 ? (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={hourData} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
              <XAxis
                dataKey="label"
                interval={2}
                tick={{ fontSize: 10.5, fill: TICK }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis hide />
              <Tooltip content={<ChartTooltip lang={lang} />} cursor={CURSOR} />
              <Bar dataKey="revenue" name={t("grand_total")} fill={PRIMARY} radius={[3, 3, 0, 0]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="text-center text-muted-foreground text-[13px] py-10">{t("no_sessions")}</div>
        )}
      </div>

      <div className="flex flex-wrap gap-4 mb-4">
        <div className="flex-1 basis-[300px] bg-card border border-border rounded-[14px] p-4.5">
          <div className="text-sm font-bold mb-3.5">{t("rep_split")}</div>
          <div className="flex justify-between text-[13px] mb-1.5">
            <span className="text-muted-foreground">{t("rep_time_rev")}</span>
            <span className="font-semibold font-mono">{formatMoney(timeRev, lang)}</span>
          </div>
          <div className="h-2.5 bg-muted rounded-md overflow-hidden mb-3.5">
            <div className="h-full bg-primary rounded-md" style={{ width: `${timePct}%` }} />
          </div>
          <div className="flex justify-between text-[13px] mb-1.5">
            <span className="text-muted-foreground">{t("rep_fb_rev")}</span>
            <span className="font-semibold font-mono">{formatMoney(fbRev, lang)}</span>
          </div>
          <div className="h-2.5 bg-muted rounded-md overflow-hidden">
            <div className="h-full rounded-md" style={{ width: `${fbPct}%`, background: "var(--chart-2)" }} />
          </div>
          {waivedMinutes > 0 && (
            <div className="flex justify-between text-[12px] mt-3.5 pt-3 border-t border-border text-muted-foreground">
              <span>{t("waived")}</span>
              <span className="font-mono">
                {waivedMinutes} {t("min_short")} · {waivedCount}
              </span>
            </div>
          )}
        </div>

        <div className="flex-1 basis-[300px] bg-card border border-border rounded-[14px] p-4.5">
          <div className="text-sm font-bold mb-3.5">{t("rep_util")}</div>
          <div className="flex flex-col gap-3">
            {utilization.map((u) => (
              <div key={u.name}>
                <div className="flex justify-between text-[12.5px] mb-1.5">
                  <span className="font-semibold">{u.name}</span>
                  <span className="text-muted-foreground font-mono">
                    {u.hours}h · {formatMoney(u.rev, lang)}
                  </span>
                </div>
                <div className="h-2 bg-muted rounded overflow-hidden">
                  <div className="h-full rounded" style={{ width: `${u.pct}%`, background: "var(--brand-deep)" }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-card border border-border rounded-[14px] p-4.5 mb-4">
        <div className="text-sm font-bold mb-3.5">{t("rep_payment_split")}</div>
        {paymentGrandTotal > 0 ? (
          <>
            <ResponsiveContainer width="100%" height={48}>
              <BarChart data={paymentChartData} layout="vertical" margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                <XAxis type="number" hide domain={[0, "dataMax"]} />
                <YAxis type="category" dataKey="name" hide />
                <Tooltip content={<ChartTooltip lang={lang} />} />
                {(Object.keys(PM_COLORS) as PaymentMethod[]).map((method, i) => (
                  <Bar
                    key={method}
                    dataKey={method}
                    name={t(METHOD_LABEL_KEY[method])}
                    stackId="pm"
                    fill={PM_COLORS[method]}
                    stroke="#fff"
                    strokeWidth={2}
                    radius={
                      i === 0
                        ? [4, 0, 0, 4]
                        : i === Object.keys(PM_COLORS).length - 1
                          ? [0, 4, 4, 0]
                          : undefined
                    }
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
              {(Object.keys(PM_COLORS) as PaymentMethod[]).map((method) => (
                <div key={method} className="flex items-center gap-1.5 text-[12.5px]">
                  <span className="w-2.5 h-2.5 rounded-full flex-none" style={{ background: PM_COLORS[method] }} />
                  <span className="text-muted-foreground">{t(METHOD_LABEL_KEY[method])}</span>
                  <span className="font-semibold font-mono">{formatMoney(paymentTotals[method], lang)}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <div className="text-center text-muted-foreground text-[13px] py-6">{t("no_sessions")}</div>
        )}
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="flex-1 basis-[280px] bg-card border border-border rounded-[14px] p-4.5">
          <div className="text-sm font-bold mb-3">{t("rep_top")}</div>
          {topItems.length > 0 ? (
            <ResponsiveContainer width="100%" height={Math.max(140, topItems.length * 34)}>
              <BarChart data={topItems} layout="vertical" margin={{ top: 0, right: 28, left: 0, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={100}
                  tick={{ fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip content={<ChartTooltip lang={lang} />} cursor={CURSOR} />
                <Bar dataKey="rev" name={t("grand_total")} fill={PRIMARY} radius={[0, 4, 4, 0]} maxBarSize={16}>
                  <LabelList
                    dataKey="qty"
                    position="right"
                    formatter={(v: string | number | boolean | null | undefined) => `×${v ?? 0}`}
                    className="text-[11px] fill-muted-foreground"
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="text-center text-muted-foreground text-[13px] py-6">{t("no_sessions")}</div>
          )}
        </div>

        <div className="flex-1 basis-[340px] bg-card border border-border rounded-[14px] p-4.5">
          <div className="flex items-center justify-between gap-2.5 mb-3">
            <div className="text-sm font-bold">{t("rep_history")}</div>
            <div className="flex items-center gap-1.5 bg-background border border-border rounded-[9px] px-2.5 py-1.5 flex-1 max-w-[200px]">
              <Search size={14} className="text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("search_ph")}
                className="border-none bg-transparent outline-none text-[13px] w-full"
              />
            </div>
          </div>
          <div className="flex flex-col gap-0.5 max-h-[320px] overflow-y-auto">
            {history.map((s) => (
              <div key={s.id} className="flex items-center gap-2.5 py-2.5 border-b border-border">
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
                      : `${s.billed_minutes} ${t("min_short")}`}
                  </div>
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
                <span className="text-[13.5px] font-bold font-mono w-[82px] text-right">
                  {formatMoney(s.total ?? 0, lang)}
                </span>
              </div>
            ))}
          </div>
          <Link
            href={
              range === "custom"
                ? `/reports/history?range=custom&month=${activeMonth}&year=${activeYear}`
                : `/reports/history?range=${range}`
            }
            className="block text-center text-[13px] font-semibold text-primary mt-3 pt-3 border-t border-border"
          >
            {t("see_more")}
          </Link>
        </div>
      </div>
      </>
      )}
    </div>
  );
}

function PeriodSkeleton() {
  return (
    <>
      <div className="mb-2">
        <Skeleton className="h-3 w-24 mb-2" />
        <div className="grid gap-3 mb-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-[14px] p-4 px-4.5 bg-card border border-border flex flex-col gap-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-6 w-24" />
            </div>
          ))}
        </div>
      </div>

      <div className="bg-card border border-border rounded-[14px] p-4.5 mb-4">
        <Skeleton className="h-4 w-32 mb-3.5" />
        <Skeleton className="h-[220px] w-full" />
      </div>

      <div className="bg-card border border-border rounded-[14px] p-4.5 mb-4">
        <Skeleton className="h-4 w-24 mb-3.5" />
        <Skeleton className="h-[200px] w-full" />
      </div>

      <div className="flex flex-wrap gap-4 mb-4">
        <div className="flex-1 basis-[300px] bg-card border border-border rounded-[14px] p-4.5 flex flex-col gap-3">
          <Skeleton className="h-4 w-24 mb-1" />
          <Skeleton className="h-2.5 w-full rounded-md" />
          <Skeleton className="h-2.5 w-full rounded-md" />
        </div>
        <div className="flex-1 basis-[300px] bg-card border border-border rounded-[14px] p-4.5 flex flex-col gap-3">
          <Skeleton className="h-4 w-24 mb-1" />
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-2 w-full rounded" />
          ))}
        </div>
      </div>

      <div className="bg-card border border-border rounded-[14px] p-4.5 mb-4">
        <Skeleton className="h-4 w-32 mb-3.5" />
        <Skeleton className="h-12 w-full rounded-md" />
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="flex-1 basis-[280px] bg-card border border-border rounded-[14px] p-4.5 flex flex-col gap-2.5">
          <Skeleton className="h-4 w-20 mb-1" />
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
        <div className="flex-1 basis-[340px] bg-card border border-border rounded-[14px] p-4.5 flex flex-col gap-2.5">
          <Skeleton className="h-4 w-28 mb-1" />
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
    </>
  );
}
