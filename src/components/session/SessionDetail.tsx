"use client";

import { useEffect, useMemo, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Minus, Plus, Wallet, XCircle } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { useAutoRefresh } from "@/lib/hooks/useAutoRefresh";
import { computeBill } from "@/lib/billing/computeBill";
import { curveOf, mapSoldPricing, type PricingPoint } from "@/lib/billing/pricing";
import { formatClock, formatMoney } from "@/lib/format";
import { addOrderItem, removeOrderItem } from "@/app/actions/sessions";
import { Button } from "@/components/ui/button";
import { CheckoutModal } from "@/components/session/CheckoutModal";
import { CancelSessionDialog } from "@/components/session/CancelSessionDialog";
import { CustomerField } from "@/components/session/CustomerField";
import type { PointRule } from "@/lib/points";
import { cn } from "@/lib/utils";
import { STALE_SESSION_MINUTES } from "@/lib/session/stale";
import type { AppSettings, MenuCategory, MenuItem, OrderItem, Session } from "@/lib/types/database";

type ActiveSession = Session & { order_items: OrderItem[] };

type OrderOptimisticAction = { type: "add" | "remove"; menuItemId: string };

export function SessionDetail({
  session,
  tableName,
  categories,
  items,
  settings,
  tiers,
  pointRule,
  pointsReady,
}: {
  session: ActiveSession;
  tableName: string;
  categories: MenuCategory[];
  items: MenuItem[];
  settings: AppSettings;
  tiers: PricingPoint[];
  pointRule: PointRule | null;
  /** False until the points migrations have run: the customer card is hidden. */
  pointsReady: boolean;
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const [activeCat, setActiveCat] = useState(categories[0]?.id ?? "");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  // Only startTransition is used — [pending] is intentionally discarded (same
  // pattern as Dashboard.tsx's handleStart). Disabling is scoped to the
  // tapped tile via pendingId below, not to the whole transition: a snack tap
  // used to disable every tile and every +/- button in the grid for the full
  // round trip, not just the one tapped.
  const [, startTransition] = useTransition();

  // A phone typed but not added yet, carried into the checkout box.
  const [phoneDraft, setPhoneDraft] = useState("");
  const customer = session.customer_id
    ? { id: session.customer_id, name: session.customer_name ?? "", phone: session.customer_phone ?? "" }
    : null;

  useAutoRefresh();

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  // useOptimistic: order lines and stock move the instant a tile is tapped,
  // reconciled against the server's real numbers once addOrderItem /
  // removeOrderItem's revalidatePath brings fresh props in. If the action
  // errors, no new base state ever arrives, so React reverts the optimistic
  // overlay back to session.order_items / stockById on its own — no manual
  // rollback needed.
  const [optimisticOrderItems, applyOptimisticOrder] = useOptimistic<OrderItem[], OrderOptimisticAction>(
    session.order_items,
    (state, action) => {
      const idx = state.findIndex((l) => l.menu_item_id === action.menuItemId);
      if (action.type === "add") {
        const menuItem = itemsById.get(action.menuItemId);
        if (idx === -1) {
          if (!menuItem) return state;
          const newLine: OrderItem = {
            id: `optimistic-${action.menuItemId}`,
            session_id: session.id,
            menu_item_id: action.menuItemId,
            name_en: menuItem.name_en,
            name_my: menuItem.name_my,
            unit_price: menuItem.price,
            qty: 1,
            line_total: menuItem.price,
            created_at: new Date().toISOString(),
          };
          return [...state, newLine];
        }
        const qty = state[idx].qty + 1;
        return state.map((l, i) => (i === idx ? { ...l, qty, line_total: l.unit_price * qty } : l));
      }
      // remove
      if (idx === -1) return state;
      if (state[idx].qty <= 1) return state.filter((_, i) => i !== idx);
      const qty = state[idx].qty - 1;
      return state.map((l, i) => (i === idx ? { ...l, qty, line_total: l.unit_price * qty } : l));
    }
  );

  const baseStockById = useMemo(() => new Map(items.map((i) => [i.id, i.stock_qty])), [items]);
  const [stockById, applyOptimisticStock] = useOptimistic<Map<string, number>, OrderOptimisticAction>(
    baseStockById,
    (state, action) => {
      const next = new Map(state);
      const delta = action.type === "add" ? -1 : 1;
      next.set(action.menuItemId, Math.max(0, (state.get(action.menuItemId) ?? 0) + delta));
      return next;
    }
  );

  // Prices frozen when the session started; a price change since then must
  // not move what this customer is charged.
  const points = useMemo(
    () => mapSoldPricing(session.sold_pricing)?.points ?? curveOf(tiers),
    [session.sold_pricing, tiers]
  );
  const bill = useMemo(
    () => computeBill(session.started_at, now, optimisticOrderItems, settings, points),
    [session, now, optimisticOrderItems, settings, points]
  );

  // Inside the free buffer when elapsed has run past the currently-billed
  // minutes — those extra minutes aren't charged until grace expires.
  const elapsedMin = (now - new Date(session.started_at).getTime()) / 60000;
  const inGrace = elapsedMin > bill.billed_minutes;
  const isStale = elapsedMin >= STALE_SESSION_MINUTES;

  const pickItems = items.filter((i) => i.is_active && i.category_id === activeCat);

  // Fixed render order for the order lines: insertion time, id as tiebreaker.
  // The server already orders the embedded relation, but a qty +/- is a row
  // UPDATE and PostgREST's default row order can shift under it - sorting here
  // guarantees a line never moves once it's on the ticket.
  const orderLines = useMemo(
    () =>
      [...optimisticOrderItems].sort(
        (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)
      ),
    [optimisticOrderItems]
  );

  function nameOf(item: { name_en: string; name_my: string }) {
    return lang === "en" ? item.name_en : item.name_my;
  }

  function handleAdd(menuItemId: string) {
    setPendingId(menuItemId);
    startTransition(async () => {
      applyOptimisticOrder({ type: "add", menuItemId });
      applyOptimisticStock({ type: "add", menuItemId });
      try {
        const result = await addOrderItem(session.id, menuItemId);
        if (result.error) toast.error(result.error);
      } finally {
        setPendingId(null);
      }
    });
  }

  function handleRemove(menuItemId: string) {
    setPendingId(menuItemId);
    startTransition(async () => {
      applyOptimisticOrder({ type: "remove", menuItemId });
      applyOptimisticStock({ type: "remove", menuItemId });
      try {
        const result = await removeOrderItem(session.id, menuItemId);
        if (result.error) toast.error(result.error);
      } finally {
        setPendingId(null);
      }
    });
  }

  return (
    <div className="max-w-[1080px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex flex-wrap gap-4 items-start">
        <div className="flex-1 basis-[380px] min-w-0 flex flex-col gap-4">
          <div
            className="rounded-2xl p-[22px] text-white"
            style={{
              background: "var(--brand-deep)",
              backgroundImage: "repeating-linear-gradient(135deg, rgba(255,255,255,.03) 0 2px, transparent 2px 24px)",
            }}
          >
            <div className="flex items-center justify-between">
              <div className="text-[17px] font-bold">{tableName}</div>
              <span className="inline-flex items-center gap-1.5 bg-white/15 rounded-full px-2.5 py-1 text-xs font-semibold">
                <span className="w-[7px] h-[7px] rounded-full bg-brand-gold animate-pulse" />
                {t("status_active")}
              </span>
            </div>
            <div className="text-[50px] font-semibold font-mono tracking-wide mt-2.5 leading-none">
              {formatClock(now - new Date(session.started_at).getTime())}
            </div>
            <div className="flex gap-5.5 mt-3.5 text-[13px] text-white/70">
              <div>
                <div className="text-[11px] text-white/55">{t("sess_since")}</div>
                <div className="font-semibold text-white">
                  {new Date(session.started_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-white/55">{t("billed")}</div>
                <div className="font-semibold text-white font-mono">
                  {bill.billed_minutes} {t("min_short")}
                </div>
              </div>
            </div>
            {inGrace && (
              <div className="mt-3 inline-flex items-center gap-1.5 bg-white/12 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-white/85">
                <span className="w-[6px] h-[6px] rounded-full bg-brand-gold" />
                {t("within_grace")}
              </div>
            )}
          </div>

          {pointsReady && (
            <CustomerField
              sessionId={session.id}
              customer={customer}
              pointRule={pointRule}
              onDraftChange={setPhoneDraft}
            />
          )}

          <div className="bg-card border border-border rounded-2xl p-4.5">
            <div className="text-[15px] font-bold mb-3.5">{t("add_items")}</div>
            <div className="flex gap-2 flex-wrap mb-4">
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActiveCat(c.id)}
                  className={cn(
                    "rounded-full px-3.5 py-2 text-[13px] font-semibold border",
                    activeCat === c.id ? "bg-primary text-primary-foreground border-primary" : "bg-card text-foreground border-border"
                  )}
                >
                  {nameOf(c)}
                </button>
              ))}
            </div>
            <div className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
              {pickItems.map((item) => {
                const stock = stockById.get(item.id) ?? 0;
                const out = stock <= 0;
                const low = !out && stock <= item.low_stock_threshold;
                const busy = pendingId === item.id;
                return (
                  <button
                    key={item.id}
                    disabled={out}
                    onClick={() => handleAdd(item.id)}
                    className={cn(
                      "text-left border rounded-xl p-3 transition-transform",
                      out
                        ? "border-border bg-muted opacity-60 cursor-not-allowed"
                        : "border-border bg-card cursor-pointer active:scale-[0.97] active:bg-secondary",
                      busy && "opacity-70"
                    )}
                  >
                    <div className="flex justify-between items-start gap-1.5">
                      <span className="text-[13.5px] font-semibold leading-snug">{nameOf(item)}</span>
                      <span
                        className={cn(
                          "text-[11px] font-semibold font-mono px-1.5 py-0.5 rounded-md flex-none",
                          out ? "bg-[var(--color-danger-soft)] text-destructive" : low ? "bg-warning-foreground text-warning" : "bg-secondary text-primary"
                        )}
                      >
                        {out ? t("out_of_stock") : stock}
                      </span>
                    </div>
                    <div className="flex justify-between items-center mt-2.5">
                      <span className="text-sm font-bold font-mono">{formatMoney(item.price, lang)}</span>
                      {busy ? (
                        <Loader2 size={18} className="animate-spin text-primary" />
                      ) : (
                        <Plus size={18} className={out ? "text-muted-foreground" : "text-primary"} />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex-1 basis-[320px] min-w-0 bg-card border border-border rounded-2xl p-4.5 sticky top-[76px]">
          <div className="text-[15px] font-bold mb-3.5">{t("current_order")}</div>
          {orderLines.length > 0 ? (
            <div className="flex flex-col gap-0.5 mb-1.5">
              {orderLines.map((line) => {
                const busy = pendingId === line.menu_item_id;
                return (
                <div key={line.id} className="flex items-center gap-2.5 py-2.5 border-b border-border">
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] font-semibold truncate">{nameOf(line)}</div>
                    <div className="text-xs text-muted-foreground font-mono">{formatMoney(line.unit_price, lang)}</div>
                  </div>
                  <div className={cn("flex items-center gap-1.5 flex-none", busy && "opacity-60")}>
                    <button
                      onClick={() => handleRemove(line.menu_item_id)}
                      className="w-7 h-7 rounded-lg border border-border bg-card inline-flex items-center justify-center cursor-pointer transition-transform active:scale-90"
                    >
                      {busy ? <Loader2 size={14} className="animate-spin" /> : <Minus size={14} />}
                    </button>
                    <span className="w-5.5 text-center font-bold font-mono">{line.qty}</span>
                    <button
                      onClick={() => handleAdd(line.menu_item_id)}
                      disabled={(stockById.get(line.menu_item_id) ?? 0) <= 0}
                      className="w-7 h-7 rounded-lg border border-secondary bg-secondary text-primary inline-flex items-center justify-center cursor-pointer transition-transform active:scale-90 disabled:opacity-50"
                    >
                      {busy ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                    </button>
                  </div>
                  <div className="w-[78px] text-right text-[13.5px] font-bold font-mono flex-none">
                    {formatMoney(line.line_total, lang)}
                  </div>
                </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center text-muted-foreground text-[13.5px] py-5.5">{t("order_empty")}</div>
          )}

          <div className="border-t border-border mt-2 pt-3.5 flex flex-col gap-2.5">
            <div className="flex justify-between text-[13.5px]">
              <span className="text-muted-foreground">
                {t("time_charge")} · {bill.billed_minutes}
                {t("min_short")}
              </span>
              <span className="font-semibold font-mono">{formatMoney(bill.time_charge, lang)}</span>
            </div>
            <div className="flex justify-between text-[13.5px]">
              <span className="text-muted-foreground">{t("food_total")}</span>
              <span className="font-semibold font-mono">{formatMoney(bill.food_total, lang)}</span>
            </div>
            <div className="flex justify-between items-center border-t border-border pt-3 mt-0.5">
              <span className="text-[15px] font-bold">{t("grand_total")}</span>
              <span className="text-[22px] font-bold font-mono text-primary">{formatMoney(bill.total, lang)}</span>
            </div>
          </div>

          <Button onClick={() => setCheckoutOpen(true)} className="w-full h-auto py-3.5 mt-4">
            <Wallet size={18} />
            {t("checkout")}
          </Button>
          <Button
            variant="outline"
            onClick={() => setCancelOpen(true)}
            className="w-full h-auto py-2.5 mt-2 text-destructive border-destructive/30 hover:bg-[var(--color-danger-soft)]"
          >
            <XCircle size={16} />
            {t("sess_cancel")}
          </Button>
        </div>
      </div>

      <CheckoutModal
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        sessionId={session.id}
        tableName={tableName}
        billedMin={bill.billed_minutes}
        timeCharge={bill.time_charge}
        foodTotal={bill.food_total}
        total={bill.total}
        waivableMin={bill.waivable_minutes}
        waiveAmount={bill.waive_amount}
        isStale={isStale}
        customer={customer}
        pointRule={pointsReady ? pointRule : null}
        phoneDraft={phoneDraft}
        onPhoneDraft={setPhoneDraft}
        onPaid={() => router.push("/dashboard")}
      />
      <CancelSessionDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        sessionId={session.id}
        tableName={tableName}
        onCancelled={() => router.push("/dashboard")}
      />
    </div>
  );
}
