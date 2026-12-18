"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, AlertTriangle } from "lucide-react";
import { fill } from "@/lib/i18n/fill";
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
import { checkoutSession, setSessionCustomer } from "@/app/actions/sessions";
import { CustomerField } from "@/components/session/CustomerField";
import { pointsAreOn, type PointRule, type SessionCustomer } from "@/lib/points";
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
  customer,
  pointRule,
  phoneDraft,
  onPhoneDraft,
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
  customer: SessionCustomer | null;
  /** Null when points are not set up: the customer box is then left out. */
  pointRule: PointRule | null;
  phoneDraft: string;
  onPhoneDraft: (phone: string) => void;
  onPaid: () => void;
}) {
  const { t, lang } = useLang();
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [waive, setWaive] = useState(false);
  const [pending, startTransition] = useTransition();

  const canWaive = waivableMin > 0;
  const effectiveWaive = canWaive && waive;
  const shownBilledMin = effectiveWaive ? billedMin - waivableMin : billedMin;
  const shownTimeCharge = effectiveWaive ? timeCharge - waiveAmount : timeCharge;
  const shownTotal = effectiveWaive ? total - waiveAmount : total;

  function confirm() {
    startTransition(async () => {
      // A phone typed but never "Added" is a customer about to lose points:
      // add them first. A wrong number stops here, before any money moves;
      // clearing the box skips it.
      if (phoneDraft.trim() && !customer) {
        const attach = await setSessionCustomer(sessionId, phoneDraft);
        if (attach.error) {
          toast.error(attach.error);
          return;
        }
        onPhoneDraft("");
      }
      const result = await checkoutSession(sessionId, method, effectiveWaive ? 1 : 0);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      // The database's own figure, not this screen's estimate.
      toast.success(`${t("toast_paid")} · ${formatMoney(result.total ?? shownTotal, lang)}`);
      if (result.earned && result.earned.points > 0) {
        toast.success(fill(t("pts_earned_toast"), { p: result.earned.points, name: result.earned.customerName }));
      }
      onOpenChange(false);
      onPaid();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px] max-h-[90vh] overflow-y-auto">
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
            <span className="font-semibold font-mono">{formatMoney(shownTimeCharge, lang)}</span>
          </div>
          {effectiveWaive && (
            <div className="flex justify-between text-[13px] mb-1.5">
              <span className="text-primary">
                {t("waived")} · {waivableMin} {t("min_short")}
              </span>
              <span className="font-semibold font-mono text-primary">−{formatMoney(waiveAmount, lang)}</span>
            </div>
          )}
          <div className="flex justify-between text-[13px] mb-2.5">
            <span className="text-muted-foreground">{t("food_total")}</span>
            <span className="font-semibold font-mono">{formatMoney(foodTotal, lang)}</span>
          </div>
          <div className="flex justify-between items-center border-t border-border pt-2.5">
            <span className="text-[15px] font-bold">{t("amount_due")}</span>
            <span className="text-[23px] font-bold font-mono text-primary">{formatMoney(shownTotal, lang)}</span>
          </div>
        </div>

        {isStale && (
          <div className="flex items-center gap-1.5 rounded-xl bg-warning-foreground text-warning px-3.5 py-2.5 text-[12.5px] font-semibold">
            <AlertTriangle size={14} className="flex-none" />
            {t("stale_session_warning")}
          </div>
        )}

        {canWaive && (
          <label className="flex items-center gap-2.5 cursor-pointer select-none rounded-xl border border-border bg-card p-3 px-3.5">
            <input
              type="checkbox"
              checked={waive}
              onChange={(e) => setWaive(e.target.checked)}
              className="w-4 h-4 accent-primary cursor-pointer"
            />
            <span className="flex-1">
              <span className="block text-[13px] font-semibold text-foreground">{t("waive_block")}</span>
              <span className="block text-[11.5px] text-muted-foreground">
                {fill(t("waive_hint"), { m: waivableMin })}
              </span>
            </span>
            <span className={cn("text-[13px] font-semibold font-mono", waive ? "text-primary" : "text-muted-foreground")}>
              −{formatMoney(waiveAmount, lang)}
            </span>
          </label>
        )}

        {pointsAreOn(pointRule) && (
          <CustomerField
            sessionId={sessionId}
            customer={customer}
            pointRule={pointRule}
            remind
            initialPhone={phoneDraft}
            onDraftChange={onPhoneDraft}
          />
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
          {t("confirm_pay")}
        </Button>
        <Button variant="ghost" onClick={() => onOpenChange(false)} className="w-full h-auto py-3 text-muted-foreground">
          {t("sess_keep_open")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
