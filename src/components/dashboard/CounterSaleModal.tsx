"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Minus, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatMoney } from "@/lib/format";
import { recordCounterSale } from "@/app/actions/sessions";
import { cn } from "@/lib/utils";
import type { MenuItem } from "@/lib/types/database";

/**
 * Drinks and snacks for someone who is not playing. Same item picker as
 * RecordSessionModal, without table, time or customer. Only ids and
 * quantities are sent; billiards.record_counter_sale prices the lines again
 * from the database and takes them off the shelf.
 */
export function CounterSaleModal({
  open,
  onOpenChange,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: MenuItem[];
}) {
  const { t, lang } = useLang();
  const [saving, startSaving] = useTransition();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [label, setLabel] = useState("");

  const onSale = items.filter((i) => i.is_active);
  const total = Object.entries(cart).reduce(
    (sum, [id, qty]) => sum + (items.find((i) => i.id === id)?.price ?? 0) * qty,
    0
  );
  const hasItems = Object.keys(cart).length > 0;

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

  // Stays open until the database confirms, so a refused sale (out of stock)
  // is never shown as saved.
  function save() {
    if (!hasItems || saving) return;
    startSaving(async () => {
      const result = await recordCounterSale({
        items: Object.entries(cart).map(([menuItemId, qty]) => ({ menuItemId, qty })),
        label: label.trim() || null,
      });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(result.total != null ? `${t("cs_toast")} · ${formatMoney(result.total, lang)}` : t("cs_toast"));
      setCart({});
      setLabel("");
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px] max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("cs_title")}</DialogTitle>
          <DialogDescription>{t("cs_subtitle")}</DialogDescription>
        </DialogHeader>

        <div>
          <FieldLabel>{t("cs_items")}</FieldLabel>
          {onSale.length === 0 ? (
            <div className="text-[13px] text-muted-foreground">{t("rec_none")}</div>
          ) : (
            <div className="grid grid-cols-2 gap-2 max-h-[300px] overflow-auto pr-1">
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

        <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <div className="text-[12px] text-muted-foreground">{hasItems ? "" : t("cs_empty")}</div>
          <div className="text-right">
            <div className="text-[11px] text-muted-foreground">{t("rec_total")}</div>
            <div className="text-[20px] font-bold font-mono text-primary">{formatMoney(total, lang)}</div>
          </div>
        </div>

        <Button onClick={save} loading={saving} disabled={!hasItems} className="w-full h-auto py-3.5">
          <Check size={18} />
          {saving ? t("rec_saving") : t("cs_save")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-[11.5px] uppercase tracking-wide text-muted-foreground font-semibold mb-1.5">{children}</div>;
}
