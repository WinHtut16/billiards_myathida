"use client";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatMoney } from "@/lib/format";
import type { OrderItem, PaymentMethod, Session } from "@/lib/types/database";
import type { DictKey } from "@/lib/i18n/dictionary";

type ClosedSession = Session & { order_items: OrderItem[] };

const METHOD_LABEL_KEY: Record<PaymentMethod, DictKey> = {
  cash: "m_cash",
  kbzpay: "m_kbzpay",
  wave: "m_wave",
  other: "m_other",
};

function fmtDateTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function SessionDetailModal({
  open,
  onOpenChange,
  session,
  tableName,
  openedByName,
  closedByName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: ClosedSession;
  tableName: string;
  openedByName: string;
  closedByName: string;
}) {
  const { t, lang } = useLang();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tableName}</DialogTitle>
          <DialogDescription>{fmtDateTime(session.started_at)}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 bg-background rounded-xl p-3.5 px-4 text-[13px]">
          <div>
            <div className="text-muted-foreground text-[11.5px]">{t("sess_start")}</div>
            <div className="font-semibold font-mono">{fmtTime(session.started_at)}</div>
          </div>
          <div>
            <div className="text-muted-foreground text-[11.5px]">{t("sess_end")}</div>
            <div className="font-semibold font-mono">{fmtTime(session.ended_at ?? session.paid_at)}</div>
          </div>
          <div>
            <div className="text-muted-foreground text-[11.5px]">{t("billed_time")}</div>
            <div className="font-semibold font-mono">
              {session.billed_minutes ?? 0} {t("min_short")}
            </div>
          </div>
          {session.waived_minutes > 0 && (
            <div>
              <div className="text-muted-foreground text-[11.5px]">{t("waived")}</div>
              <div className="font-semibold font-mono">
                {session.waived_minutes} {t("min_short")}
              </div>
            </div>
          )}
          <div>
            <div className="text-muted-foreground text-[11.5px]">{t("opened_by")}</div>
            <div className="font-semibold truncate">{openedByName}</div>
          </div>
          <div>
            <div className="text-muted-foreground text-[11.5px]">{t("closed_by")}</div>
            <div className="font-semibold truncate">{closedByName}</div>
          </div>
        </div>

        <div>
          <div className="text-[13px] font-semibold text-[#4a4d44] mb-2">{t("food_items")}</div>
          {session.order_items.length > 0 ? (
            <div className="flex flex-col gap-0.5">
              {session.order_items.map((line) => (
                <div key={line.id} className="flex items-center gap-2.5 py-2 border-b border-[#f1efe8] text-[13px]">
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{lang === "en" ? line.name_en : line.name_my}</div>
                    <div className="text-xs text-muted-foreground font-mono">
                      {line.qty} × {formatMoney(line.unit_price, lang)}
                    </div>
                  </div>
                  <div className="font-bold font-mono">{formatMoney(line.line_total, lang)}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[13px] text-muted-foreground py-2">{t("no_food_items")}</div>
          )}
        </div>

        <div className="border-t border-[#eeece5] pt-3 flex flex-col gap-1.5 text-[13px]">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("time_charge")}</span>
            <span className="font-semibold font-mono">{formatMoney(session.time_charge ?? 0, lang)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("food_total")}</span>
            <span className="font-semibold font-mono">{formatMoney(session.food_total, lang)}</span>
          </div>
          <div className="flex justify-between items-center border-t border-[#eeece5] pt-2 mt-0.5">
            <span className="font-bold">{t("grand_total")}</span>
            <span className="text-lg font-bold font-mono text-primary">{formatMoney(session.total ?? 0, lang)}</span>
          </div>
          <div className="flex justify-between text-xs text-muted-foreground mt-1">
            <span>{t("pay_method")}</span>
            <span className="font-semibold">{session.payment_method ? t(METHOD_LABEL_KEY[session.payment_method]) : "—"}</span>
          </div>
          <div className="flex justify-between text-[11px] text-[#a8aaa0] mt-1">
            <span>{t("session_ref")}</span>
            <span className="font-mono">{session.id.slice(0, 8)}</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
