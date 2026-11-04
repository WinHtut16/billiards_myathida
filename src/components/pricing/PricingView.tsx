"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatMoney } from "@/lib/format";
import { updatePricing } from "@/app/actions/pricing";
import { pricingErrorKey } from "@/lib/settings/pricing-validate";
import type { PricingPoint } from "@/lib/billing/pricing";
import type { AppSettings } from "@/lib/types/database";

const byDuration = (a: PricingPoint, b: PricingPoint) => a.durationMinutes - b.durationMinutes;

/**
 * The rate card. Same screen as the game shop's Pricing card: a price per
 * duration (the 60-minute row is locked), add/remove rows, then minimum,
 * block size and grace. Only future sessions are affected — a session
 * freezes the card when it starts.
 */
export function PricingView({
  tiers,
  settings,
  canEdit,
}: {
  tiers: PricingPoint[];
  settings: AppSettings;
  canEdit: boolean;
}) {
  const { t, lang } = useLang();
  const [pending, startTransition] = useTransition();
  const [original, setOriginal] = useState(() => ({
    points: [...tiers].sort(byDuration),
    minMinutes: settings.min_minutes,
    incrementMinutes: settings.increment_minutes,
    graceMinutes: settings.grace_minutes,
  }));
  const [points, setPoints] = useState<PricingPoint[]>(original.points);
  const [draft, setDraft] = useState({
    minMinutes: original.minMinutes,
    incrementMinutes: original.incrementMinutes,
    graceMinutes: original.graceMinutes,
  });

  const dirty =
    JSON.stringify(points) !== JSON.stringify(original.points) ||
    draft.minMinutes !== original.minMinutes ||
    draft.incrementMinutes !== original.incrementMinutes ||
    draft.graceMinutes !== original.graceMinutes;

  const errorKey = pricingErrorKey({ points, ...draft });
  const sixty = points.find((p) => p.durationMinutes === 60)?.rate ?? 0;

  const setPoint = (i: number, patch: Partial<PricingPoint>) =>
    setPoints((list) => list.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));

  function save() {
    const sorted = [...points].sort(byDuration);
    startTransition(async () => {
      const result = await updatePricing({ points: sorted, ...draft });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      setPoints(sorted);
      setOriginal({ points: sorted, ...draft });
      toast.success(t("pricing_saved"));
    });
  }

  const rows: { key: keyof typeof draft; label: string; sub?: string }[] = [
    { key: "minMinutes", label: t("pricing_min"), sub: t("pricing_min_sub") },
    { key: "incrementMinutes", label: t("pricing_inc") },
    { key: "graceMinutes", label: t("pricing_grace") },
  ];

  return (
    <div className="max-w-[520px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="bg-card border border-border rounded-[14px] p-5">
        <div className="text-[15px] font-bold">{t("pricing_title")}</div>
        <div className="text-[12.5px] text-muted-foreground mb-4">{t("pricing_sub")}</div>

        <div className="text-[13px] font-semibold mb-2">{t("pricing_durations")}</div>
        <div className="flex flex-col gap-2.5 mb-4">
          {points.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                value={p.durationMinutes}
                disabled={!canEdit || pending || p.durationMinutes === 60}
                onChange={(e) => setPoint(i, { durationMinutes: Math.floor(Number(e.target.value) || 0) })}
                className="w-[76px] rounded-lg border border-border bg-card px-2.5 py-2 text-right text-[14px] font-semibold font-mono outline-none disabled:bg-muted disabled:text-muted-foreground"
              />
              <span className="text-[12px] text-muted-foreground">{t("pricing_min_unit")}</span>
              <input
                type="number"
                min={0}
                value={p.rate}
                disabled={!canEdit || pending}
                onChange={(e) => setPoint(i, { rate: Number(e.target.value) || 0 })}
                className="ml-auto w-[120px] rounded-lg border border-border bg-card px-3 py-2 text-right text-[14px] font-semibold font-mono outline-none disabled:bg-muted disabled:text-muted-foreground"
              />
              <button
                type="button"
                onClick={() => setPoints((list) => list.filter((_, idx) => idx !== i))}
                disabled={!canEdit || pending || p.durationMinutes === 60}
                title={t("pricing_remove")}
                aria-label={t("pricing_remove")}
                className="p-2 text-muted-foreground hover:text-destructive disabled:opacity-30"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setPoints((list) => [...list, { durationMinutes: 0, rate: 0 }])}
            disabled={!canEdit || pending}
            className="self-start inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-primary disabled:opacity-45 mt-1"
          >
            <Plus size={15} />
            {t("pricing_add")}
          </button>
        </div>

        <div className="flex flex-col gap-3.5 border-t border-border pt-4">
          {rows.map((r) => (
            <div key={r.key} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold">{r.label}</div>
                {r.sub && <div className="text-[12px] text-muted-foreground">{r.sub}</div>}
              </div>
              <input
                type="number"
                min={0}
                value={draft[r.key]}
                disabled={!canEdit || pending}
                onChange={(e) => setDraft((d) => ({ ...d, [r.key]: Math.floor(Number(e.target.value) || 0) }))}
                className="w-[120px] rounded-lg border border-border bg-card px-3 py-2.5 text-right text-[15px] font-semibold font-mono outline-none disabled:bg-muted disabled:text-muted-foreground"
              />
            </div>
          ))}
        </div>

        {errorKey && <div className="text-[12px] text-destructive mt-3">{t(errorKey)}</div>}
        <div className="text-[12px] text-muted-foreground leading-relaxed mt-3.5">
          {canEdit ? t("pricing_future") : t("pricing_readonly")}
        </div>

        <Button
          onClick={save}
          loading={pending}
          disabled={!canEdit || !dirty || !!errorKey}
          className="w-full h-auto py-3.5 mt-4"
        >
          <Check size={18} />
          {t("pricing_save")} · {formatMoney(sixty, lang)} / 60 {t("min_short")}
        </Button>
      </div>
    </div>
  );
}
