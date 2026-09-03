"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronLeft, AlertTriangle, Trash2 } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { previewBulkDelete, deleteBulkSessions } from "@/app/actions/sessions";
import { MonthYearSelect } from "@/components/reports/MonthYearSelect";
import { Button } from "@/components/ui/button";
import { TypeToConfirmDialog } from "@/components/ui/type-to-confirm-dialog";
import type { DictKey } from "@/lib/i18n/dictionary";

type Mode = "month" | "age";
type AgePreset = "3m" | "6m" | "1y" | "custom";

const PRESET_LABEL_KEY: Record<Exclude<AgePreset, "custom">, DictKey> = {
  "3m": "delete_history_preset_3m",
  "6m": "delete_history_preset_6m",
  "1y": "delete_history_preset_1y",
};

const MIN_AGE_DAYS = 7;

function monthsAgo(n: number): Date {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  return d;
}

function toDateInputValue(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function isCutoffTooRecent(toIso: string): boolean {
  return new Date(toIso) > new Date(Date.now() - MIN_AGE_DAYS * 24 * 3600 * 1000);
}

export function ManageHistoryPage() {
  const { t, lang } = useLang();
  const router = useRouter();

  const now = new Date();
  const [mode, setMode] = useState<Mode>("month");
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [agePreset, setAgePreset] = useState<AgePreset>("3m");
  const [customCutoff, setCustomCutoff] = useState(toDateInputValue(monthsAgo(3)));

  const [preview, setPreview] = useState<{ count: number; revenue: number } | null>(null);
  const [previewPending, startPreview] = useTransition();
  const [, startDelete] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { from, to } = (() => {
    if (mode === "month") {
      const fromD = new Date(year, month - 1, 1);
      const toD = new Date(month === 12 ? year + 1 : year, month === 12 ? 0 : month, 1);
      return { from: fromD.toISOString(), to: toD.toISOString() };
    }
    const cutoff =
      agePreset === "3m" ? monthsAgo(3) : agePreset === "6m" ? monthsAgo(6) : agePreset === "1y" ? monthsAgo(12) : new Date(customCutoff);
    return { from: null as string | null, to: cutoff.toISOString() };
  })();

  const cutoffTooRecent = isCutoffTooRecent(to);

  useEffect(() => {
    startPreview(async () => {
      const result = await previewBulkDelete(from, to);
      if (!result.error) setPreview({ count: result.count ?? 0, revenue: result.revenue ?? 0 });
    });
  }, [from, to]);

  async function handleDelete() {
    const result = await deleteBulkSessions(from, to);
    if (result.error) return { error: result.error };
    toast.success(t("toast_history_deleted").replace("{count}", String(result.deleted ?? 0)));
    setPreview(null);
    startPreview(async () => {
      const p = await previewBulkDelete(from, to);
      if (!p.error) setPreview({ count: p.count ?? 0, revenue: p.revenue ?? 0 });
    });
    router.refresh();
    return {};
  }

  const fromLabel = from ? new Date(from).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
  const toLabel = new Date(to).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

  return (
    <div className="max-w-[560px] mx-auto flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex items-center gap-2.5">
        <Link
          href="/reports"
          className="w-[38px] h-[38px] rounded-[10px] border border-border bg-card inline-flex items-center justify-center flex-none"
        >
          <ChevronLeft size={20} />
        </Link>
        <div className="text-[17px] font-bold">{t("rep_manage_history")}</div>
      </div>

      <div className="flex items-start gap-2.5 bg-[var(--color-danger-soft)] border border-destructive/30 rounded-[12px] p-3.5 px-4 text-[13px] text-destructive">
        <AlertTriangle size={18} className="flex-none mt-0.5" />
        <div>{t("delete_history_warning")}</div>
      </div>

      <div className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-4">
        <div className="inline-flex bg-muted rounded-[11px] p-1 self-start">
          {(["month", "age"] as Mode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={cn(
                "border-none rounded-lg px-4 py-2 text-[13px] font-semibold cursor-pointer",
                mode === m ? "bg-card shadow-sm text-foreground" : "bg-transparent text-muted-foreground"
              )}
            >
              {m === "month" ? t("delete_history_mode_month") : t("delete_history_mode_age")}
            </button>
          ))}
        </div>

        {mode === "month" ? (
          <MonthYearSelect
            month={month}
            year={year}
            onChange={(m, y) => {
              setMonth(m);
              setYear(y);
            }}
          />
        ) : (
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap gap-1.5">
              {(["3m", "6m", "1y"] as Exclude<AgePreset, "custom">[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setAgePreset(p)}
                  className={cn(
                    "rounded-full px-3.5 py-2 text-[13px] font-semibold border cursor-pointer",
                    agePreset === p ? "bg-primary text-primary-foreground border-primary" : "bg-card text-foreground border-border"
                  )}
                >
                  {t(PRESET_LABEL_KEY[p])}
                </button>
              ))}
              <button
                onClick={() => setAgePreset("custom")}
                className={cn(
                  "rounded-full px-3.5 py-2 text-[13px] font-semibold border cursor-pointer",
                  agePreset === "custom" ? "bg-primary text-primary-foreground border-primary" : "bg-card text-foreground border-border"
                )}
              >
                {t("delete_history_preset_custom")}
              </button>
            </div>
            {agePreset === "custom" && (
              <input
                type="date"
                value={customCutoff}
                onChange={(e) => setCustomCutoff(e.target.value)}
                className="border border-input rounded-[9px] px-3 py-2 text-sm bg-card self-start"
              />
            )}
          </div>
        )}

        <div className="bg-background rounded-xl p-3.5 px-4 text-[13px]">
          {previewPending ? (
            <div className="text-muted-foreground">{t("delete_history_checking")}</div>
          ) : preview && preview.count > 0 ? (
            <div>
              {t("delete_history_preview")
                .replace("{count}", String(preview.count))
                .replace("{revenue}", formatMoney(preview.revenue, lang))
                .replace("{from}", fromLabel)
                .replace("{to}", toLabel)}
            </div>
          ) : (
            <div className="text-muted-foreground">{t("delete_history_none")}</div>
          )}
          {cutoffTooRecent && (
            <div className="text-destructive mt-1.5">{t("delete_history_too_recent")}</div>
          )}
        </div>

        <Button
          variant="destructive"
          disabled={!preview || preview.count === 0 || cutoffTooRecent}
          onClick={() => setConfirmOpen(true)}
          className="self-start h-auto py-3 px-6"
        >
          <Trash2 size={16} />
          {t("delete_history_title")}
        </Button>
      </div>

      <TypeToConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t("delete_history_title")}
        description={
          preview
            ? t("delete_history_preview")
                .replace("{count}", String(preview.count))
                .replace("{revenue}", formatMoney(preview.revenue, lang))
                .replace("{from}", fromLabel)
                .replace("{to}", toLabel)
            : ""
        }
        confirmWord="DELETE"
        confirmLabel={t("delete_history_title")}
        onConfirm={() => startDeleteAsync()}
      />
    </div>
  );

  function startDeleteAsync(): Promise<{ error?: string } | void> {
    return new Promise((resolve) => {
      startDelete(async () => {
        const result = await handleDelete();
        resolve(result);
      });
    });
  }
}
