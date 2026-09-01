"use client";

import { useState } from "react";
import { Download, Loader2, TriangleAlert, Database } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";

type Scope = "all" | "month" | "range";

/**
 * Download the hall's books as a spreadsheet.
 *
 * Fetch → blob → anchor rather than a plain link: the route answers 403/500 as
 * JSON, and an <a> would navigate the browser to that JSON instead of showing
 * why it refused.
 */
export function ExportPanel() {
  const { t } = useLang();
  const now = new Date();
  const [scope, setScope] = useState<Scope>("all");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const years = Array.from({ length: 4 }, (_, i) => now.getFullYear() - i);

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const params = new URLSearchParams({ scope });
      if (scope === "month") {
        params.set("year", String(year));
        params.set("month", String(month));
      }
      if (scope === "range") {
        if (!from || !to) {
          setError(t("exp_pick_range"));
          return;
        }
        params.set("from", from);
        params.set("to", to);
      }

      const res = await fetch(`/admin/billiards/api/export?${params}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.error ?? t("exp_failed"));
        return;
      }

      const blob = await res.blob();
      const name =
        res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ??
        "myathida-billiards.xlsx";

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError(t("exp_failed"));
    } finally {
      setBusy(false);
    }
  }

  const field =
    "w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card outline-none disabled:opacity-60";
  const label =
    "block text-[11px] tracking-[.1em] uppercase text-muted-foreground font-semibold mb-1.5";

  return (
    <div className="max-w-[640px] flex flex-col gap-4">
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-[13px] text-destructive">
          <TriangleAlert size={16} className="mt-px flex-none" />
          <div className="flex-1">{error}</div>
          <button onClick={() => setError(null)} className="font-semibold underline underline-offset-2">
            {t("exp_dismiss")}
          </button>
        </div>
      )}

      <div className="bg-card border border-border rounded-[14px] p-[22px]">
        <div className="flex items-center gap-2.5 mb-1.5">
          <span className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center text-muted-foreground">
            <Database size={16} />
          </span>
          <h2 className="text-[15px] font-bold m-0">{t("exp_title")}</h2>
        </div>
        <p className="text-[12.5px] text-muted-foreground leading-relaxed m-0 mb-5">
          {t("exp_intro")}
        </p>

        <div className="inline-flex bg-muted rounded-[11px] p-1 text-[12.5px] font-semibold mb-4 w-full">
          {(["all", "month", "range"] as Scope[]).map((s) => (
            <button
              key={s}
              onClick={() => setScope(s)}
              disabled={busy}
              className={`flex-1 text-center rounded-lg px-3 py-1.5 ${
                scope === s ? "bg-card shadow-sm" : "text-muted-foreground"
              }`}
            >
              {t(s === "all" ? "exp_all" : s === "month" ? "exp_month_scope" : "exp_range")}
            </button>
          ))}
        </div>

        {scope === "month" && (
          <div className="flex gap-3 mb-4">
            <label className="flex-1">
              <span className={label}>{t("exp_month")}</span>
              <select value={month} onChange={(e) => setMonth(Number(e.target.value))} disabled={busy} className={field}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>{String(m).padStart(2, "0")}</option>
                ))}
              </select>
            </label>
            <label className="flex-1">
              <span className={label}>{t("exp_year")}</span>
              <select value={year} onChange={(e) => setYear(Number(e.target.value))} disabled={busy} className={field}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
          </div>
        )}

        {scope === "range" && (
          <div className="flex gap-3 mb-4">
            <label className="flex-1">
              <span className={label}>{t("exp_from")}</span>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} disabled={busy} className={field} />
            </label>
            <label className="flex-1">
              <span className={label}>{t("exp_to")}</span>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} disabled={busy} className={field} />
            </label>
          </div>
        )}

        <button
          onClick={download}
          disabled={busy}
          className="flex items-center gap-2 bg-primary text-primary-foreground rounded-lg px-5 py-3 text-sm font-semibold disabled:opacity-45"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          {busy ? t("exp_building") : t("exp_download")}
        </button>

        <p className="text-[11.5px] text-muted-foreground leading-relaxed mt-4 mb-0">
          {t("exp_snapshot_note")}
        </p>
      </div>
    </div>
  );
}
