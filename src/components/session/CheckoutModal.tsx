"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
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
import { checkoutSession } from "@/app/actions/sessions";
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
  onPaid: () => void;
}) {
  const { t, lang } = useLang();
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await checkoutSession(sessionId, method);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(`${t("toast_paid")} · ${formatMoney(total, lang)}`);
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
            {tableName} · {billedMin} {t("min_short")}
          </DialogDescription>
        </DialogHeader>

        <div className="bg-background rounded-xl p-3.5 px-4">
          <div className="flex justify-between text-[13px] mb-1.5">
            <span className="text-muted-foreground">{t("time_charge")}</span>
            <span className="font-semibold font-mono">{formatMoney(timeCharge, lang)}</span>
          </div>
          <div className="flex justify-between text-[13px] mb-2.5">
            <span className="text-muted-foreground">{t("food_total")}</span>
            <span className="font-semibold font-mono">{formatMoney(foodTotal, lang)}</span>
          </div>
          <div className="flex justify-between items-center border-t border-border pt-2.5">
            <span className="text-[15px] font-bold">{t("amount_due")}</span>
            <span className="text-[23px] font-bold font-mono text-primary">{formatMoney(total, lang)}</span>
          </div>
        </div>

        <div className="text-[13px] font-semibold text-[#4a4d44] mt-1">{t("pay_method")}</div>
        <div className="grid grid-cols-2 gap-2.5">
          {METHODS.map((m) => (
            <button
              key={m}
              onClick={() => setMethod(m)}
              className={cn(
                "border-[1.5px] rounded-xl p-3.5 text-sm font-semibold cursor-pointer",
                method === m ? "border-primary bg-secondary text-primary" : "border-border bg-card text-[#4a4d44]"
              )}
            >
              {t(METHOD_LABEL_KEY[m])}
            </button>
          ))}
        </div>

        <Button onClick={confirm} disabled={pending} className="w-full h-auto py-3.5 mt-1">
          <Check size={18} />
          {t("confirm_pay")}
        </Button>
        <Button variant="ghost" onClick={() => onOpenChange(false)} className="w-full h-auto py-3 text-muted-foreground">
          {t("cancel")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
