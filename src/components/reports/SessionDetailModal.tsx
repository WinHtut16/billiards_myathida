"use client";

import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertTriangle, ClipboardList, Minus, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { fill } from "@/lib/i18n/fill";
import { formatMoney } from "@/lib/format";
import { previewCorrection } from "@/lib/billing/computeBill";
import { hourlyCurve, mapSoldPricing, type SoldPricing } from "@/lib/billing/pricing";
import {
  voidClosedSessionTime,
  correctSession,
  editSessionFood,
  type FoodChange,
} from "@/app/actions/sessions";
import { LateCustomer } from "@/components/reports/LateCustomer";
import type { PointRule } from "@/lib/points";
import { cn } from "@/lib/utils";
import { isCounterSale } from "@/lib/session/counter";
import type { AppSettings, MenuItem, OrderItem, PaymentMethod, Session } from "@/lib/types/database";
import type { DictKey } from "@/lib/i18n/dictionary";

type ClosedSession = Session & { order_items: OrderItem[] };
type Mode = "none" | "time" | "food" | "cancel";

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

/** A row from before price snapshots existed: rebuild one from its own rate. */
function soldPricingOf(session: Session, settings: AppSettings): SoldPricing {
  return (
    mapSoldPricing(session.sold_pricing) ?? {
      points: hourlyCurve(session.rate_per_hour ?? settings.hourly_rate),
      minMinutes: settings.min_minutes,
      incrementMinutes: settings.increment_minutes,
      graceMinutes: settings.grace_minutes,
    }
  );
}

/**
 * Receipt for a closed session, with the game shop's three separate repairs
 * — kept apart so they are never one mis-click from each other:
 *   Fix the time          any active admin, re-prices off the frozen card
 *   Edit food & drinks    any active admin, stock moves with it
 *   Cancel this session   superadmin only, zeroes the charge
 * Each needs a reason and shows the new figure before saving.
 */
export function SessionDetailModal({
  open,
  onOpenChange,
  session,
  tableName,
  openedByName,
  closedByName,
  voidedByName,
  correctedByName,
  foodEditedByName,
  settings,
  items,
  isSuperadmin,
  pointsReady,
  pointRule,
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
  foodEditedByName?: string;
  settings: AppSettings;
  items: MenuItem[];
  isSuperadmin?: boolean;
  /** False until the points migrations have run: the customer part is hidden. */
  pointsReady: boolean;
  pointRule: PointRule | null;
  onVoided?: (session: Session) => void;
  onCorrected?: (session: Session & { order_items?: OrderItem[] }) => void;
}) {
  const { t, lang } = useLang();
  const [mode, setMode] = useState<Mode>("none");
  const [pending, startTransition] = useTransition();

  // ── Fix the time ──
  const [correctMinutes, setCorrectMinutes] = useState(() => String(session.actual_minutes ?? session.billed_minutes ?? ""));
  const [correctReason, setCorrectReason] = useState("");
  const parsedMinutes = Number(correctMinutes);
  const minutesValid = Number.isInteger(parsedMinutes) && parsedMinutes > 0;
  const sold = useMemo(() => soldPricingOf(session, settings), [session, settings]);
  const preview = minutesValid ? previewCorrection(parsedMinutes, sold, session.food_total) : null;

  // ── Edit food ──
  const [qtyById, setQtyById] = useState<Record<string, number>>({});
  const [adds, setAdds] = useState<Record<string, number>>({});
  const [addPick, setAddPick] = useState("");
  const [foodReason, setFoodReason] = useState("");

  // ── Cancel ──
  const [voidReason, setVoidReason] = useState("");
  const [voidFood, setVoidFood] = useState(false);

  const isVoided = !!session.void_reason;
  // Counter sale: no table, no time. Time fields and "fix the time" are
  // hidden, and voiding one always returns its items to stock.
  const isCounter = isCounterSale(session);
  const nameOf = (x: { name_en: string; name_my: string }) => (lang === "en" ? x.name_en : x.name_my);

  function switchMode(next: Mode) {
    setMode((m) => (m === next ? "none" : next));
  }

  function submitCorrect() {
    if (!minutesValid) {
      toast.error(t("correct_minutes_invalid"));
      return;
    }
    startTransition(async () => {
      const result = await correctSession(session.id, parsedMinutes, correctReason.trim());
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(t("toast_corrected"));
      setMode("none");
      setCorrectReason("");
      if (result.session) onCorrected?.(result.session);
    });
  }

  // Food edit: a line stepped to 0 is a remove (struck through, one tap to
  // undo); everything is sent as one batch under one reason.
  const foodChanges: FoodChange[] = [
    ...session.order_items.flatMap((line): FoodChange[] => {
      const q = qtyById[line.id];
      if (q === undefined || q === line.qty) return [];
      return q <= 0 ? [{ kind: "remove", order_item_id: line.id }] : [{ kind: "set_qty", order_item_id: line.id, qty: q }];
    }),
    ...Object.entries(adds)
      .filter(([, q]) => q > 0)
      .map(([id, q]): FoodChange => ({ kind: "add", menu_item_id: id, qty: q })),
  ];
  const newFoodTotal =
    session.order_items.reduce((sum, l) => sum + l.unit_price * Math.max(0, qtyById[l.id] ?? l.qty), 0) +
    Object.entries(adds).reduce((sum, [id, q]) => sum + (items.find((i) => i.id === id)?.price ?? 0) * q, 0);

  function submitFood() {
    if (foodChanges.length === 0) {
      toast.error(t("edit_food_nothing"));
      return;
    }
    startTransition(async () => {
      const result = await editSessionFood(session.id, foodChanges, foodReason.trim());
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(t("toast_saved"));
      setMode("none");
      setQtyById({});
      setAdds({});
      setFoodReason("");
      if (result.session) onCorrected?.(result.session);
    });
  }

  function submitVoid() {
    startTransition(async () => {
      const result = await voidClosedSessionTime(session.id, voidReason.trim(), isCounter || voidFood);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(t("toast_saved"));
      setMode("none");
      if (result.session) onVoided?.(result.session);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {tableName}
            {session.is_recorded && !isCounter && (
              <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                <ClipboardList size={11} />
                {t("recorded_badge")}
              </span>
            )}
          </DialogTitle>
          <DialogDescription>
            {fmtDateTime(session.started_at)}
            {session.label ? ` · ${session.label}` : ""}
          </DialogDescription>
        </DialogHeader>

        {isVoided && (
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

        {!isVoided && session.correction_reason && (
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

        {!isVoided && session.food_edit_reason && (
          <div className="rounded-xl border border-secondary bg-secondary/40 p-3 px-3.5 text-[12.5px]">
            <div className="flex items-center gap-1.5 font-semibold text-primary mb-1">
              <Pencil size={14} className="flex-none" />
              {t("food_corrected_badge")}
            </div>
            <div className="text-foreground">{session.food_edit_reason}</div>
            {session.original_food_total != null && (
              <div className="text-muted-foreground mt-1">
                {fill(t("food_corrected_from"), {
                  v: formatMoney(session.original_food_total, lang),
                  n: formatMoney(session.food_total, lang),
                })}
              </div>
            )}
            <div className="text-muted-foreground mt-1">
              {t("corrected_by")}: {foodEditedByName ?? "—"} · {fmtDateTime(session.food_edited_at ?? null)}
            </div>
          </div>
        )}

        {isCounter && <div className="text-[12.5px] text-muted-foreground">{t("cs_no_time")}</div>}

        <div className="grid grid-cols-2 gap-3 bg-background rounded-xl p-3.5 px-4 text-[13px]">
          {!isCounter && (
            <>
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
            </>
          )}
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
          {session.order_items.length > 0 || mode === "food" ? (
            <div className="flex flex-col gap-0.5">
              {session.order_items.map((line) => {
                const q = qtyById[line.id] ?? line.qty;
                const removed = mode === "food" && q <= 0;
                return (
                  <div key={line.id} className="flex items-center gap-2.5 py-2 border-b border-border text-[13px]">
                    <div className={cn("flex-1 min-w-0", removed && "line-through text-muted-foreground")}>
                      <div className="font-semibold truncate">{nameOf(line)}</div>
                      <div className="text-xs text-muted-foreground font-mono">
                        {mode === "food" ? q : line.qty} × {formatMoney(line.unit_price, lang)}
                      </div>
                    </div>
                    {mode === "food" ? (
                      removed ? (
                        <button
                          type="button"
                          onClick={() => setQtyById((m) => ({ ...m, [line.id]: line.qty }))}
                          className="inline-flex items-center gap-1 text-[12px] font-semibold text-primary"
                        >
                          <Undo2 size={13} />
                          {t("undo")}
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5 flex-none">
                          <button type="button" onClick={() => setQtyById((m) => ({ ...m, [line.id]: q - 1 }))} className="w-7 h-7 rounded-lg border border-border bg-card inline-flex items-center justify-center">
                            {q <= 1 ? <Trash2 size={13} /> : <Minus size={13} />}
                          </button>
                          <span className="w-5 text-center font-bold font-mono">{q}</span>
                          <button type="button" onClick={() => setQtyById((m) => ({ ...m, [line.id]: q + 1 }))} className="w-7 h-7 rounded-lg border border-border bg-card inline-flex items-center justify-center">
                            <Plus size={13} />
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="font-bold font-mono">{formatMoney(line.line_total, lang)}</div>
                    )}
                  </div>
                );
              })}
              {mode === "food" &&
                Object.entries(adds).map(([id, q]) => {
                  const item = items.find((i) => i.id === id);
                  if (!item || q <= 0) return null;
                  return (
                    <div key={`add-${id}`} className="flex items-center gap-2.5 py-2 border-b border-border text-[13px]">
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold truncate text-primary">+ {nameOf(item)}</div>
                        <div className="text-xs text-muted-foreground font-mono">
                          {q} × {formatMoney(item.price, lang)}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 flex-none">
                        <button type="button" onClick={() => setAdds((a) => ({ ...a, [id]: q - 1 }))} className="w-7 h-7 rounded-lg border border-border bg-card inline-flex items-center justify-center">
                          {q <= 1 ? <Trash2 size={13} /> : <Minus size={13} />}
                        </button>
                        <span className="w-5 text-center font-bold font-mono">{q}</span>
                        <button type="button" onClick={() => setAdds((a) => ({ ...a, [id]: q + 1 }))} disabled={q >= item.stock_qty} className="w-7 h-7 rounded-lg border border-border bg-card inline-flex items-center justify-center disabled:opacity-40">
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          ) : (
            <div className="text-[13px] text-muted-foreground py-2">{t("no_food_items")}</div>
          )}
        </div>

        <div className="border-t border-border pt-3 flex flex-col gap-1.5 text-[13px]">
          {!isCounter && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t("time_charge")}</span>
              <span className="font-semibold font-mono">{formatMoney(session.time_charge ?? 0, lang)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t("food_total")}</span>
            <span className="font-semibold font-mono">{formatMoney(session.food_total, lang)}</span>
          </div>
          <div className="flex justify-between items-center border-t border-border pt-2 mt-0.5">
            <span className="font-bold">{t("grand_total")}</span>
            <span className={cn("text-lg font-bold font-mono text-primary", isVoided && "line-through text-muted-foreground")}>
              {formatMoney(session.total ?? 0, lang)}
            </span>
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

        {!isVoided && !isCounter && pointsReady && mode === "none" && (
          <LateCustomer
            session={session}
            isSuperadmin={!!isSuperadmin}
            pointRule={pointRule}
            onChanged={onCorrected}
          />
        )}

        {!isVoided && (
          <div className="border-t border-border pt-3 flex flex-wrap gap-2">
            {!isCounter && (
              <ModeButton active={mode === "time"} onClick={() => switchMode("time")}>
                {t("correct_action")}
              </ModeButton>
            )}
            <ModeButton active={mode === "food"} onClick={() => switchMode("food")}>
              {t("edit_food")}
            </ModeButton>
            {isSuperadmin && (
              <ModeButton active={mode === "cancel"} danger onClick={() => switchMode("cancel")}>
                {t("void_action")}
              </ModeButton>
            )}
          </div>
        )}

        {mode === "time" && !isCounter && (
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
            <div className="text-[11.5px] text-muted-foreground">{t("fix_time_hint")}</div>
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
            <Button
              loading={pending}
              disabled={!minutesValid || correctReason.trim() === ""}
              onClick={submitCorrect}
              className="w-full h-auto py-2.5"
            >
              {t("correct_confirm")}
            </Button>
          </div>
        )}

        {mode === "food" && (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <select
                value={addPick}
                onChange={(e) => setAddPick(e.target.value)}
                className="flex-1 rounded-lg border border-border bg-card px-3 py-2.5 text-[13px] outline-none"
              >
                <option value="">{t("edit_food_add")}…</option>
                {items
                  .filter((i) => i.is_active && i.stock_qty > 0)
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {nameOf(i)} · {formatMoney(i.price, lang)}
                    </option>
                  ))}
              </select>
              <Button
                type="button"
                variant="outline"
                disabled={!addPick}
                onClick={() => {
                  setAdds((a) => ({ ...a, [addPick]: (a[addPick] ?? 0) + 1 }));
                  setAddPick("");
                }}
                className="h-auto"
              >
                <Plus size={15} />
              </Button>
            </div>
            <textarea
              value={foodReason}
              onChange={(e) => setFoodReason(e.target.value)}
              placeholder={t("edit_food_reason_ph")}
              rows={2}
              className="w-full rounded-lg border border-border bg-card p-2.5 text-[13px] outline-none resize-none"
            />
            {foodChanges.length > 0 && (
              <div className="text-[12px] text-muted-foreground">
                {t("food_total")}: {formatMoney(session.food_total, lang)} → {formatMoney(newFoodTotal, lang)} ·{" "}
                {t("grand_total")}: {formatMoney((session.time_charge ?? 0) + newFoodTotal, lang)}
              </div>
            )}
            <Button
              loading={pending}
              disabled={foodChanges.length === 0 || foodReason.trim() === ""}
              onClick={submitFood}
              className="w-full h-auto py-2.5"
            >
              {t("edit_food_confirm")}
            </Button>
          </div>
        )}

        {mode === "cancel" && isSuperadmin && (
          <div className="flex flex-col gap-2">
            <div className="text-[12px] text-muted-foreground">{t("cancel_closed_note")}</div>
            <textarea
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder={t("void_reason_ph")}
              rows={2}
              className="w-full rounded-lg border border-border bg-card p-2.5 text-[13px] outline-none resize-none"
            />
            {!isCounter && (
            <label className="flex items-start gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={voidFood}
                onChange={(e) => setVoidFood(e.target.checked)}
                className="w-4 h-4 accent-warning cursor-pointer mt-0.5"
              />
              <span className="text-[12.5px] text-foreground">{t("return_food")}</span>
            </label>
            )}
            <Button
              variant="destructive"
              loading={pending}
              disabled={voidReason.trim() === ""}
              onClick={submitVoid}
              className="w-full h-auto py-2.5"
            >
              {t("sess_cancel_confirm")}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ModeButton({
  active,
  danger,
  onClick,
  children,
}: {
  active: boolean;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-lg border px-3 py-2 text-[12.5px] font-semibold",
        danger
          ? active
            ? "border-destructive bg-[var(--color-danger-soft)] text-destructive"
            : "border-destructive/30 text-destructive"
          : active
            ? "border-primary bg-secondary text-primary"
            : "border-border text-foreground"
      )}
    >
      {children}
    </button>
  );
}
