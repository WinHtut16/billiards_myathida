"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Minus, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { fill } from "@/lib/i18n/fill";
import { formatMoney } from "@/lib/format";
import { previewRecorded } from "@/lib/billing/computeBill";
import { curveOf, type PricingPoint } from "@/lib/billing/pricing";
import { recordSession } from "@/app/actions/sessions";
import { cn } from "@/lib/utils";
import type { AppSettings, MenuItem, PoolTable } from "@/lib/types/database";

const PRESETS = [30, 60, 90, 120];

/**
 * Type in a session nobody started. Port of the game shop's
 * RecordSessionModal: table, duration presets or custom minutes, food, a
 * customer note, and a live total. Only ids and quantities are sent;
 * billiards.record_session prices everything again from the database.
 */
export function RecordSessionModal({
  open,
  onOpenChange,
  tableId,
  tables,
  busyTableIds,
  settings,
  tiers,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tableId: string | null;
  tables: PoolTable[];
  busyTableIds: Set<string>;
  settings: AppSettings;
  tiers: PricingPoint[];
  items: MenuItem[];
}) {
  const { t, lang } = useLang();
  const [saving, startSaving] = useTransition();
  const available = tables.filter((tb) => tb.is_active && !busyTableIds.has(tb.id));
  const [tid, setTid] = useState<string>(tableId ?? available[0]?.id ?? "");
  const [minutes, setMinutes] = useState(60);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [label, setLabel] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const points = useMemo(() => curveOf(tiers), [tiers]);
  const onSale = items.filter((i) => i.is_active);
  const foodTotal = Object.entries(cart).reduce(
    (sum, [id, qty]) => sum + (items.find((i) => i.id === id)?.price ?? 0) * qty,
    0
  );
  const preview = minutes > 0 ? previewRecorded(minutes, settings, points, foodTotal) : null;
  const sixty = tiers.find((p) => p.durationMinutes === 60)?.rate ?? settings.hourly_rate;

  function setQty(id: string, delta: number) {
    setCart((c) => {
      const stock = items.find((i) => i.id === id)?.stock_qty ?? 0;
      const next = Math.min(stock, Math.max(0, (c[id] ?? 0) + delta));
      const copy = { ...c };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  }

  // Stays open until the database confirms: closing early would claim a
  // sale was recorded when it may have been refused (out of stock, timer
  // running on that table).
  function save() {
    if (!tid || minutes <= 0 || saving) return;
    startSaving(async () => {
      const result = await recordSession({
        tableId: tid,
        minutes,
        items: Object.entries(cart).map(([menuItemId, qty]) => ({ menuItemId, qty })),
        label: label.trim() || null,
        customerPhone: phone.trim() || null,
      });
      if (result.error && result.field === "phone") {
        // Nothing was recorded. Keep the dialog so only the phone needs fixing.
        setPhoneError(result.error);
        return;
      }
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(
        result.total != null ? `${t("toast_recorded")} · ${formatMoney(result.total, lang)}` : t("toast_recorded")
      );
      if (result.earned && result.earned.points > 0) {
        toast.success(fill(t("pts_earned_toast"), { p: result.earned.points, name: result.earned.customerName }));
      }
      if (result.customerWarning) toast.warning(result.customerWarning);
      setCart({});
      setLabel("");
      setPhone("");
      setPhoneError(null);
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("rec_title")}</DialogTitle>
          <DialogDescription>{t("rec_subtitle")}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <FieldLabel>{t("rec_table")}</FieldLabel>
            <select
              value={tid}
              onChange={(e) => setTid(e.target.value)}
              className="w-full rounded-lg border border-border bg-card px-3 py-2.5 text-[13.5px] outline-none"
            >
              {available.map((tb) => (
                <option key={tb.id} value={tb.id}>
                  {tb.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel>{t("rec_rate")}</FieldLabel>
            <div className="rounded-lg border border-border bg-muted px-3 py-2.5 text-[13.5px] font-mono">
              {formatMoney(sixty, lang)} / 60 {t("min_short")}
            </div>
          </div>
        </div>

        <div>
          <FieldLabel>{t("rec_duration")}</FieldLabel>
          <div className="grid grid-cols-5 gap-2">
            {PRESETS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMinutes(m)}
                className={cn(
                  "rounded-lg border py-2.5 text-[13.5px] font-semibold font-mono",
                  minutes === m ? "border-primary bg-secondary text-primary" : "border-border bg-card"
                )}
              >
                {m}
                <span className="text-[11px] text-muted-foreground"> {t("min_short")}</span>
              </button>
            ))}
            <input
              type="number"
              min={1}
              value={minutes}
              onChange={(e) => setMinutes(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
              aria-label={t("rec_custom_minutes")}
              className="rounded-lg border border-border bg-card py-2.5 text-center text-[13.5px] font-semibold font-mono outline-none"
            />
          </div>
          <div className="text-[11.5px] text-muted-foreground mt-1.5">
            {fill(t("rec_charge_rule"), {
              m: settings.min_minutes,
              inc: settings.increment_minutes,
              g: settings.grace_minutes,
            })}
            {preview && preview.billed_minutes !== minutes && (
              <> · {fill(t("rec_charged_as"), { c: preview.billed_minutes })}</>
            )}
          </div>
        </div>

        <div>
          <FieldLabel>{t("rec_food")}</FieldLabel>
          {onSale.length === 0 ? (
            <div className="text-[13px] text-muted-foreground">{t("rec_none")}</div>
          ) : (
            <div className="grid grid-cols-2 gap-2 max-h-[200px] overflow-auto pr-1">
              {onSale.map((item) => {
                const qty = cart[item.id] ?? 0;
                const out = item.stock_qty <= 0;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg border px-3 py-2",
                      qty > 0 ? "border-primary bg-secondary" : "border-border",
                      out && "opacity-50"
                    )}
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold truncate">{lang === "en" ? item.name_en : item.name_my}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">{formatMoney(item.price, lang)}</div>
                    </div>
                    {qty > 0 ? (
                      <div className="flex items-center gap-1.5 flex-none">
                        <button type="button" onClick={() => setQty(item.id, -1)} className="w-6 h-6 rounded-md border border-border bg-card inline-flex items-center justify-center">
                          <Minus size={12} />
                        </button>
                        <span className="w-4 text-center font-bold font-mono text-[13px]">{qty}</span>
                        <button type="button" onClick={() => setQty(item.id, 1)} disabled={qty >= item.stock_qty} className="w-6 h-6 rounded-md border border-border bg-card inline-flex items-center justify-center disabled:opacity-40">
                          <Plus size={12} />
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => setQty(item.id, 1)} disabled={out} className="w-7 h-7 rounded-md border border-border bg-card inline-flex items-center justify-center flex-none disabled:cursor-not-allowed">
                        <Plus size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <FieldLabel>
            {t("rec_label")} <span className="normal-case font-normal">{t("rec_optional")}</span>
          </FieldLabel>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Ko Aung"
            className="w-full rounded-lg border border-border bg-card px-3 py-2.5 text-[13.5px] outline-none"
          />
        </div>

        <div>
          <FieldLabel>
            {t("pts_record_phone")} <span className="normal-case font-normal">{t("rec_optional")}</span>
          </FieldLabel>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setPhoneError(null);
            }}
            placeholder={t("pts_phone_ph")}
            aria-invalid={!!phoneError}
            className={cn(
              "w-full rounded-lg border bg-card px-3 py-2.5 text-[13.5px] font-mono outline-none",
              phoneError ? "border-destructive" : "border-border"
            )}
          />
          <div className={cn("text-[11.5px] mt-1.5", phoneError ? "text-destructive" : "text-muted-foreground")}>
            {phoneError ?? t("pts_record_hint")}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          {preview && (
            <div className="text-[12px] text-muted-foreground">
              {t("rec_time")} <span className="font-mono">{formatMoney(preview.time_charge, lang)}</span>
              {foodTotal > 0 && (
                <>
                  {" · "}
                  {t("rec_food_total")} <span className="font-mono">{formatMoney(foodTotal, lang)}</span>
                </>
              )}
            </div>
          )}
          <div className="text-right">
            <div className="text-[11px] text-muted-foreground">{t("rec_total")}</div>
            <div className="text-[20px] font-bold font-mono text-primary">
              {preview ? formatMoney(preview.total, lang) : "—"}
            </div>
          </div>
        </div>

        <Button onClick={save} loading={saving} disabled={!tid || minutes <= 0} className="w-full h-auto py-3.5">
          <Check size={18} />
          {saving ? t("rec_saving") : t("rec_save")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-[11.5px] uppercase tracking-wide text-muted-foreground font-semibold mb-1.5">{children}</div>;
}
