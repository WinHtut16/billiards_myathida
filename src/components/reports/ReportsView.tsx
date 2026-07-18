"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OrderItem, PaymentMethod, PoolTable, Session } from "@/lib/types/database";
import type { DictKey } from "@/lib/i18n/dictionary";

type ClosedSession = Session & { order_items: OrderItem[] };
type Range = "day" | "week" | "month";

const METHOD_LABEL_KEY: Record<PaymentMethod, DictKey> = {
  cash: "m_cash",
  kbzpay: "m_kbzpay",
  wave: "m_wave",
  other: "m_other",
};

export function ReportsView({
  range,
  sessions,
  tables,
}: {
  range: Range;
  sessions: ClosedSession[];
  tables: PoolTable[];
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [query, setQuery] = useState("");

  const tableName = useMemo(() => new Map(tables.map((tb) => [tb.id, tb.name])), [tables]);

  const totalRev = sessions.reduce((a, s) => a + (s.total ?? 0), 0);
  const timeRev = sessions.reduce((a, s) => a + (s.time_charge ?? 0), 0);
  const fbRev = sessions.reduce((a, s) => a + (s.food_total ?? 0), 0);
  const avg = sessions.length ? Math.round(totalRev / sessions.length) : 0;
  const timePct = totalRev ? Math.round((timeRev / totalRev) * 100) : 0;
  const fbPct = totalRev ? Math.round((fbRev / totalRev) * 100) : 0;

  const waivedMinutes = sessions.reduce((a, s) => a + (s.waived_minutes ?? 0), 0);
  const waivedCount = sessions.filter((s) => (s.waived_minutes ?? 0) > 0).length;

  const utilMap = new Map<string, { min: number; rev: number }>();
  for (const s of sessions) {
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
    .slice(0, 6);

  const q = query.toLowerCase();
  const history = sessions
    .filter((s) => {
      if (!q) return true;
      const tn = (tableName.get(s.table_id) ?? "").toLowerCase();
      const method = s.payment_method ? t(METHOD_LABEL_KEY[s.payment_method]).toLowerCase() : "";
      return tn.includes(q) || method.includes(q);
    })
    .slice(0, 40);

  return (
    <div className="max-w-[1080px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="inline-flex bg-[#eae8e1] rounded-[11px] p-1 mb-4.5">
        {(["day", "week", "month"] as Range[]).map((r) => (
          <button
            key={r}
            onClick={() => router.push(`/reports?range=${r}`)}
            className={cn(
              "border-none rounded-lg px-4 py-2 text-[13px] font-semibold cursor-pointer",
              range === r ? "bg-card shadow-sm text-foreground" : "bg-transparent text-muted-foreground"
            )}
          >
            {t(`range_${r}` as DictKey)}
          </button>
        ))}
      </div>

      <div className="grid gap-3 mb-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
        <div className="rounded-[14px] p-4 px-4.5 text-[#eef3ef]" style={{ background: "#234a38" }}>
          <div className="text-[12.5px] text-[#9bc3ad]">{t("rep_total_rev")}</div>
          <div className="text-[26px] font-bold font-mono mt-1">{formatMoney(totalRev, lang)}</div>
        </div>
        <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
          <div className="text-[12.5px] text-muted-foreground">{t("rep_sessions")}</div>
          <div className="text-[26px] font-bold font-mono mt-1">{sessions.length}</div>
        </div>
        <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
          <div className="text-[12.5px] text-muted-foreground">{t("rep_avg")}</div>
          <div className="text-[26px] font-bold font-mono mt-1">{formatMoney(avg, lang)}</div>
        </div>
        <div className="bg-card border border-border rounded-[14px] p-4 px-4.5">
          <div className="text-[12.5px] text-muted-foreground">{t("rep_fb_rev")}</div>
          <div className="text-[26px] font-bold font-mono mt-1">{formatMoney(fbRev, lang)}</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 mb-4">
        <div className="flex-1 basis-[300px] bg-card border border-border rounded-[14px] p-4.5">
          <div className="text-sm font-bold mb-3.5">{t("rep_split")}</div>
          <div className="flex justify-between text-[13px] mb-1.5">
            <span className="text-muted-foreground">{t("rep_time_rev")}</span>
            <span className="font-semibold font-mono">{formatMoney(timeRev, lang)}</span>
          </div>
          <div className="h-2.5 bg-[#eef0ec] rounded-md overflow-hidden mb-3.5">
            <div className="h-full bg-primary rounded-md" style={{ width: `${timePct}%` }} />
          </div>
          <div className="flex justify-between text-[13px] mb-1.5">
            <span className="text-muted-foreground">{t("rep_fb_rev")}</span>
            <span className="font-semibold font-mono">{formatMoney(fbRev, lang)}</span>
          </div>
          <div className="h-2.5 bg-[#eef0ec] rounded-md overflow-hidden">
            <div className="h-full rounded-md" style={{ width: `${fbPct}%`, background: "#c69a3a" }} />
          </div>
          {waivedMinutes > 0 && (
            <div className="flex justify-between text-[12px] mt-3.5 pt-3 border-t border-[#f1efe8] text-muted-foreground">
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
                <div className="h-2 bg-[#eef0ec] rounded overflow-hidden">
                  <div className="h-full rounded" style={{ width: `${u.pct}%`, background: "#234a38" }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="flex-1 basis-[280px] bg-card border border-border rounded-[14px] p-4.5">
          <div className="text-sm font-bold mb-3">{t("rep_top")}</div>
          <div className="flex flex-col gap-0.5">
            {topItems.map((ti, i) => (
              <div key={ti.name_en} className="flex items-center gap-3 py-2.5 border-b border-[#f1efe8]">
                <span className="w-[22px] h-[22px] rounded-md bg-secondary text-primary text-xs font-bold inline-flex items-center justify-center flex-none font-mono">
                  {i + 1}
                </span>
                <span className="flex-1 text-[13.5px] font-semibold min-w-0 truncate">
                  {lang === "en" ? ti.name_en : ti.name_my}
                </span>
                <span className="text-[13px] text-muted-foreground font-mono">×{ti.qty}</span>
                <span className="text-[13.5px] font-bold font-mono w-20 text-right">{formatMoney(ti.rev, lang)}</span>
              </div>
            ))}
          </div>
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
              <div key={s.id} className="flex items-center gap-2.5 py-2.5 border-b border-[#f1efe8]">
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-semibold">{tableName.get(s.table_id)}</div>
                  <div className="text-[11.5px] text-muted-foreground">
                    {s.paid_at &&
                      new Date(s.paid_at).toLocaleString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                    · {s.billed_minutes} {t("min_short")}
                  </div>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#f0efe9] text-muted-foreground flex-none">
                  {s.payment_method ? t(METHOD_LABEL_KEY[s.payment_method]) : ""}
                </span>
                <span className="text-[13.5px] font-bold font-mono w-[82px] text-right">
                  {formatMoney(s.total ?? 0, lang)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
