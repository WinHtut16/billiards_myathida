"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatMoney } from "@/lib/format";
import { checkoutSession, voidActiveSession } from "@/app/actions/sessions";
import type { PaymentMethod } from "@/lib/types/database";
import { cn } from "@/lib/utils";

const METHODS: PaymentMethod[] = ["cash", "kbzpay", "wave", "other"];
const METHOD_LABEL_KEY: Record<PaymentMethod, "m_cash" | "m_kbzpay" | "m_wave" | "m_other"> = {
  cash: "m_cash",
  kbzpay: "m_kbzpay",
  wave: "m_wave",
  other: "m_other",
};

export function CheckoutModal({
  open,
  onOpenChange,
  sessionId,
  tableName,
  billedMin,
  timeCharge,
  foodTotal,
  total,
  waivableMin,
  waiveAmount,
  isStale,
  onPaid,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  tableName: string;
  billedMin: number;
  timeCharge: number;
  foodTotal: number;
  total: number;
  waivableMin: number;
  waiveAmount: number;
  isStale?: boolean;
  onPaid: () => void;
}) {
  const { t, lang } = useLang();
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [waive, setWaive] = useState(false);
  const [voidMode, setVoidMode] = useState(!!isStale);
  const [voidReason, setVoidReason] = useState("");
  const [voidFood, setVoidFood] = useState(false);
  const [pending, startTransition] = useTransition();

  const canWaive = waivableMin > 0;
  const effectiveWaive = canWaive && waive;
  const shownBilledMin = effectiveWaive ? billedMin - waivableMin : billedMin;
  const shownTimeCharge = voidMode ? timeCharge : effectiveWaive ? timeCharge - waiveAmount : timeCharge;
  const shownFoodTotal = voidMode && voidFood ? 0 : foodTotal;
  const shownTotal = voidMode ? shownFoodTotal : effectiveWaive ? total - waiveAmount : total;

  function confirm() {
    if (voidMode && voidReason.trim().length === 0) {
      toast.error(t("void_reason_required"));
      return;
    }
    startTransition(async () => {
      const result = voidMode
        ? await voidActiveSession(sessionId, method, voidReason.trim(), voidFood)
        : await checkoutSession(sessionId, method, effectiveWaive ? 1 : 0);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(`${t("toast_paid")} · ${formatMoney(shownTotal, lang)}`);
      onOpenChange(false);
      onPaid();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>{t("pay_title")}</DialogTitle>
          <DialogDescription>
            {tableName} · {shownBilledMin} {t("min_short")}
          </DialogDescription>
        </DialogHeader>

        <div className="bg-background rounded-xl p-3.5 px-4">
          <div className="flex justify-between text-[13px] mb-1.5">
            <span className="text-muted-foreground">
              {t("time_charge")} · {shownBilledMin} {t("min_short")}
            </span>
            <span className={cn("font-semibold font-mono", voidMode && "line-through text-muted-foreground")}>
              {formatMoney(shownTimeCharge, lang)}
            </span>
          </div>
          {effectiveWaive && !voidMode && (
            <div className="flex justify-between text-[13px] mb-1.5">
              <span className="text-primary">
                {t("waived")} · {waivableMin} {t("min_short")}
              </span>
              <span className="font-semibold font-mono text-primary">−{formatMoney(waiveAmount, lang)}</span>
            </div>
          )}
          <div className="flex justify-between text-[13px] mb-2.5">
            <span className="text-muted-foreground">{t("food_total")}</span>
            <span className={cn("font-semibold font-mono", voidMode && voidFood && "line-through text-muted-foreground")}>
              {formatMoney(foodTotal, lang)}
            </span>
          </div>
          <div className="flex justify-between items-center border-t border-border pt-2.5">
            <span className="text-[15px] font-bold">{t("amount_due")}</span>
            <span className="text-[23px] font-bold font-mono text-primary">{formatMoney(shownTotal, lang)}</span>
          </div>
        </div>

        {canWaive && !voidMode && (
          <label className="flex items-center gap-2.5 cursor-pointer select-none rounded-xl border border-border bg-card p-3 px-3.5">
            <input
              type="checkbox"
              checked={waive}
              onChange={(e) => setWaive(e.target.checked)}
              className="w-4 h-4 accent-primary cursor-pointer"
            />
            <span className="flex-1 text-[13px] font-semibold text-foreground">{t("waive_block")}</span>
            <span className={cn("text-[13px] font-semibold font-mono", waive ? "text-primary" : "text-muted-foreground")}>
              −{formatMoney(waiveAmount, lang)}
            </span>
          </label>
        )}

        {voidMode && (
          <div className="rounded-xl border border-warning/40 bg-warning-foreground p-3 px-3.5">
            <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-warning mb-2">
              <AlertTriangle size={14} className="flex-none" />
              {t("void_action")}
            </div>
            <textarea
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder={t("void_reason_ph")}
              rows={2}
              className="w-full rounded-lg border border-border bg-card p-2.5 text-[13px] outline-none resize-none"
            />
            <label className="flex items-start gap-2 cursor-pointer select-none mt-2">
              <input
                type="checkbox"
                checked={voidFood}
                onChange={(e) => setVoidFood(e.target.checked)}
                className="w-4 h-4 accent-warning cursor-pointer mt-0.5"
              />
              <span className="text-[12.5px] text-foreground">{t("void_food_checkbox")}</span>
            </label>
          </div>
        )}

        <div className="text-[13px] font-semibold text-foreground mt-1">{t("pay_method")}</div>
        <div className="grid grid-cols-2 gap-2.5">
          {METHODS.map((m) => (
            <button
              key={m}
              onClick={() => setMethod(m)}
              className={cn(
                "border-[1.5px] rounded-xl p-3.5 text-sm font-semibold cursor-pointer",
                method === m ? "border-primary bg-secondary text-primary" : "border-border bg-card text-foreground"
              )}
            >
              {t(METHOD_LABEL_KEY[m])}
            </button>
          ))}
        </div>

        <Button onClick={confirm} loading={pending} className="w-full h-auto py-3.5 mt-1">
          <Check size={18} />
          {voidMode ? t("void_confirm") : t("confirm_pay")}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => setVoidMode((v) => !v)}
          className={cn(
            "w-full h-auto py-2.5 text-[12.5px]",
            voidMode
              ? "text-muted-foreground"
              : "border-warning/40 bg-warning-foreground text-warning hover:bg-warning-foreground/70"
          )}
        >
          {!voidMode && <AlertTriangle size={14} />}
          {voidMode ? t("void_link_cancel") : t("void_link")}
        </Button>
        <Button variant="ghost" onClick={() => onOpenChange(false)} className="w-full h-auto py-3 text-muted-foreground">
          {t("cancel")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
