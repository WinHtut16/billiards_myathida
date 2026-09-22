"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertTriangle, Pencil } from "lucide-react";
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
import { previewCorrection } from "@/lib/billing/computeBill";
import { voidClosedSessionTime, correctSession } from "@/app/actions/sessions";
import type { AppSettings, OrderItem, PaymentMethod, Session } from "@/lib/types/database";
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
  voidedByName,
  correctedByName,
  settings,
  isSuperadmin,
  onVoided,
  onCorrected,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  session: ClosedSession;
  tableName: string;
  openedByName: string;
  closedByName: string;
  voidedByName?: string;
  correctedByName?: string;
  settings: AppSettings;
  isSuperadmin?: boolean;
  onVoided?: (session: Session) => void;
  onCorrected?: (session: Session) => void;
}) {
  const { t, lang } = useLang();
  const [showVoidForm, setShowVoidForm] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voidFood, setVoidFood] = useState(false);
  const [showCorrectForm, setShowCorrectForm] = useState(false);
  const [correctMinutes, setCorrectMinutes] = useState(() => String(session.actual_minutes ?? session.billed_minutes ?? ""));
  const [correctReason, setCorrectReason] = useState("");
  const [pending, startTransition] = useTransition();

  function submitVoid() {
    if (voidReason.trim().length === 0) {
      toast.error(t("void_reason_required"));
      return;
    }
    startTransition(async () => {
      const result = await voidClosedSessionTime(session.id, voidReason.trim(), voidFood);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(t("toast_saved"));
      setShowVoidForm(false);
      if (result.session) onVoided?.(result.session);
    });
  }

  const parsedMinutes = Number(correctMinutes);
  const minutesValid = Number.isFinite(parsedMinutes) && parsedMinutes > 0;
  const preview = minutesValid
    ? previewCorrection(parsedMinutes, settings, session.rate_per_hour ?? settings.hourly_rate, session.food_total)
    : null;

  function submitCorrect() {
    if (!minutesValid) {
      toast.error(t("correct_minutes_invalid"));
      return;
    }
    if (correctReason.trim().length === 0) {
      toast.error(t("correct_reason_required"));
      return;
    }
    startTransition(async () => {
      const result = await correctSession(session.id, parsedMinutes, correctReason.trim());
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(t("toast_corrected"));
      setShowCorrectForm(false);
      setCorrectReason("");
      if (result.session) onCorrected?.(result.session);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[480px] max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tableName}</DialogTitle>
          <DialogDescription>{fmtDateTime(session.started_at)}</DialogDescription>
        </DialogHeader>

        {session.void_reason && (
          <div className="rounded-xl border border-warning/40 bg-warning-foreground p-3 px-3.5 text-[12.5px]">
            <div className="flex items-center gap-1.5 font-semibold text-warning mb-1">
              <AlertTriangle size={14} className="flex-none" />
              {t("void_badge")}
              {session.order_items.length > 0 && session.food_total === 0 && (
                <span className="font-normal text-muted-foreground">· {t("void_food_badge")}</span>
              )}
            </div>
            <div className="text-foreground">{session.void_reason}</div>
            <div className="text-muted-foreground mt-1">
              {t("void_by")}: {voidedByName ?? "—"} · {fmtDateTime(session.voided_at)}
            </div>
          </div>
        )}

        {!session.void_reason && session.correction_reason && (
          <div className="rounded-xl border border-secondary bg-secondary/40 p-3 px-3.5 text-[12.5px]">
            <div className="flex items-center gap-1.5 font-semibold text-primary mb-1">
              <Pencil size={14} className="flex-none" />
              {t("corrected_badge")}
            </div>
            <div className="text-foreground">{session.correction_reason}</div>
            {session.original_billed_minutes != null && session.original_total != null && (
              <div className="text-muted-foreground mt-1">
                {t("correct_was")}: {session.original_billed_minutes} {t("min_short")} ·{" "}
                {formatMoney(session.original_total, lang)} → {t("correct_now")}: {session.billed_minutes}{" "}
                {t("min_short")} · {formatMoney(session.total ?? 0, lang)}
              </div>
            )}
            <div className="text-muted-foreground mt-1">
              {t("corrected_by")}: {correctedByName ?? "—"} · {fmtDateTime(session.corrected_at ?? null)}
            </div>
          </div>
        )}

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
          <div className="text-[13px] font-semibold text-foreground mb-2">{t("food_items")}</div>
          {session.order_items.length > 0 ? (
            <div className="flex flex-col gap-0.5">
              {session.order_items.map((line) => (
                <div key={line.id} className="flex items-center gap-2.5 py-2 border-b border-border text-[13px]">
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

        <div className="border-t border-border pt-3 flex flex-col gap-1.5 text-[13px]">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("time_charge")}</span>
            <span className="font-semibold font-mono">{formatMoney(session.time_charge ?? 0, lang)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("food_total")}</span>
            <span className="font-semibold font-mono">{formatMoney(session.food_total, lang)}</span>
          </div>
          <div className="flex justify-between items-center border-t border-border pt-2 mt-0.5">
            <span className="font-bold">{t("grand_total")}</span>
            <span className="text-lg font-bold font-mono text-primary">{formatMoney(session.total ?? 0, lang)}</span>
          </div>
          <div className="flex justify-between text-xs text-muted-foreground mt-1">
            <span>{t("pay_method")}</span>
            <span className="font-semibold">{session.payment_method ? t(METHOD_LABEL_KEY[session.payment_method]) : "—"}</span>
          </div>
          <div className="flex justify-between text-[11px] text-muted-foreground mt-1">
            <span>{t("session_ref")}</span>
            <span className="font-mono">{session.id.slice(0, 8)}</span>
          </div>
        </div>

        {!session.void_reason && (
          <div className="border-t border-border pt-3">
            {showCorrectForm ? (
              <div className="flex flex-col gap-2">
                <label className="text-[12px] font-semibold text-foreground">{t("correct_minutes_label")}</label>
                <input
                  type="number"
                  min={1}
                  value={correctMinutes}
                  onChange={(e) => setCorrectMinutes(e.target.value)}
                  placeholder={t("correct_minutes_ph")}
                  className="w-full rounded-lg border border-border bg-card p-2.5 text-[13px] outline-none font-mono"
                />
                <textarea
                  value={correctReason}
                  onChange={(e) => setCorrectReason(e.target.value)}
                  placeholder={t("correct_reason_ph")}
                  rows={2}
                  className="w-full rounded-lg border border-border bg-card p-2.5 text-[13px] outline-none resize-none"
                />
                {preview && (
                  <div className="text-[12px] text-muted-foreground">
                    {t("correct_was")}: {session.billed_minutes} {t("min_short")} · {formatMoney(session.total ?? 0, lang)}
                    {" → "}
                    {t("correct_now")}: {preview.billed_minutes} {t("min_short")} · {formatMoney(preview.total, lang)}
                  </div>
                )}
                <div className="flex gap-2">
                  <Button loading={pending} onClick={submitCorrect} className="flex-1 h-auto py-2.5">
                    {t("correct_confirm")}
                  </Button>
                  <Button variant="ghost" disabled={pending} onClick={() => setShowCorrectForm(false)} className="h-auto py-2.5">
                    {t("cancel")}
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowCorrectForm(true)}
                className="text-[12.5px] font-semibold text-primary cursor-pointer bg-transparent border-none"
              >
                {t("correct_action")}
              </button>
            )}
          </div>
        )}

        {isSuperadmin && !session.void_reason && (
          <div className="border-t border-border pt-3">
            {showVoidForm ? (
              <div className="flex flex-col gap-2">
                <textarea
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder={t("void_reason_ph")}
                  rows={2}
                  className="w-full rounded-lg border border-border bg-card p-2.5 text-[13px] outline-none resize-none"
                />
                <label className="flex items-start gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={voidFood}
                    onChange={(e) => setVoidFood(e.target.checked)}
                    className="w-4 h-4 accent-warning cursor-pointer mt-0.5"
                  />
                  <span className="text-[12.5px] text-foreground">{t("void_food_checkbox")}</span>
                </label>
                <div className="flex gap-2">
                  <Button variant="destructive" loading={pending} onClick={submitVoid} className="flex-1 h-auto py-2.5">
                    {t("void_confirm")}
                  </Button>
                  <Button variant="ghost" disabled={pending} onClick={() => setShowVoidForm(false)} className="h-auto py-2.5">
                    {t("cancel")}
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowVoidForm(true)}
                className="text-[12.5px] font-semibold text-destructive cursor-pointer bg-transparent border-none"
              >
                {t("void_action")}
              </button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
