"use client";

import { Play, ArrowUpRight, Coffee, AlertTriangle, ClipboardList, Circle, Clock, CircleDot } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatClock } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { OrderItem, PoolTable, Session, TableState } from "@/lib/types/database";
import type { DictKey } from "@/lib/i18n/dictionary";
import { cn } from "@/lib/utils";
import { STALE_SESSION_MINUTES } from "@/lib/session/stale";

type ActiveSession = Session & { order_items: OrderItem[] };

/** Tapping the chip cycles it, same order as the game shop's TV tiles. */
export const NEXT_STATE: Record<TableState, TableState> = {
  free: "reserved",
  reserved: "occupied",
  occupied: "free",
};

const STATE_ICON: Record<TableState, typeof Circle> = { free: Circle, reserved: Clock, occupied: CircleDot };
const STATE_LABEL: Record<TableState, DictKey> = {
  free: "state_free",
  reserved: "state_reserved",
  occupied: "state_occupied",
};
const STATE_ARIA: Record<TableState, DictKey> = {
  free: "state_mark_free",
  reserved: "state_mark_reserved",
  occupied: "state_mark_occupied",
};
const STATE_CHIP: Record<TableState, string> = {
  free: "bg-muted text-muted-foreground",
  reserved: "bg-warning-foreground text-warning",
  occupied: "bg-secondary text-primary",
};

export function TableCard({
  table,
  session,
  elapsedMs,
  estimate,
  orderCount,
  onStart,
  starting,
  onOpen,
  onRecord,
  onCycleState,
  stateBusy,
}: {
  table: PoolTable;
  session?: ActiveSession;
  elapsedMs: number;
  estimate: string;
  orderCount: number;
  onStart: () => void;
  starting?: boolean;
  onOpen: () => void;
  onRecord: () => void;
  onCycleState: () => void;
  stateBusy?: boolean;
}) {
  const { t } = useLang();
  const isActive = !!session;
  const isStale = isActive && elapsedMs >= STALE_SESSION_MINUTES * 60000;
  const state: TableState = table.state ?? "free";
  const StateIcon = STATE_ICON[state];

  return (
    <div
      className={cn(
        "border border-border rounded-2xl bg-card p-[18px] flex flex-col gap-3",
        isActive && "shadow-[0_1px_3px_rgba(35,74,56,0.08)]",
        !isActive && state === "reserved" && "border-warning/40",
        !isActive && state === "occupied" && "border-primary/40"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[17px] font-bold truncate">{table.name}</div>
          {isActive && session.label && (
            <div className="text-[12px] text-muted-foreground truncate">{session.label}</div>
          )}
        </div>
        {isActive ? (
          <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold bg-secondary text-primary">
            <span className="w-[7px] h-[7px] rounded-full bg-primary animate-pulse" />
            {t("status_active")}
          </span>
        ) : (
          // Manual chip for holding a table without billing anyone. The
          // database refuses it while a timer runs, so it can never
          // contradict a live session.
          <button
            type="button"
            onClick={onCycleState}
            disabled={stateBusy}
            aria-label={t(STATE_ARIA[NEXT_STATE[state]])}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold border border-black/10 hover:border-black/25 active:scale-95 transition-all disabled:opacity-60",
              STATE_CHIP[state]
            )}
          >
            <StateIcon size={12} />
            {t(STATE_LABEL[state])}
          </button>
        )}
      </div>

      {isActive ? (
        <div>
          <div className="text-[34px] font-semibold font-mono tracking-wide leading-none">
            {formatClock(elapsedMs)}
          </div>
          <div className="text-xs text-muted-foreground mt-1">{t("dash_elapsed")}</div>
          <div className="flex items-center justify-between mt-3.5 pt-3 border-t border-border">
            <div>
              <div className="text-[11px] text-muted-foreground">{t("dash_running")}</div>
              <div className="text-base font-bold font-mono text-primary">{estimate}</div>
            </div>
            {orderCount > 0 && (
              <span className="inline-flex items-center gap-1.5 bg-warning-foreground text-warning rounded-full px-2.5 py-1 text-xs font-semibold">
                <Coffee size={13} />
                {orderCount}
              </span>
            )}
          </div>
          {isStale && (
            <div className="flex items-center gap-1.5 mt-2.5 bg-warning-foreground text-warning rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold">
              <AlertTriangle size={13} className="flex-none" />
              {t("stale_session_warning")}
            </div>
          )}
        </div>
      ) : (
        <div className="py-2 text-muted-foreground text-[13.5px]">{t("dash_free_hint")}</div>
      )}

      {isActive ? (
        <Button
          onClick={onOpen}
          variant="secondary"
          className="w-full h-auto py-3 border border-secondary bg-secondary text-primary hover:bg-secondary"
        >
          <ArrowUpRight size={18} />
          {t("open_session")}
        </Button>
      ) : (
        <>
          <Button onClick={onStart} loading={starting} className="w-full h-auto py-3 shadow-[0_2px_8px_rgba(47,109,79,.22)]">
            <Play size={18} />
            {t("start")}
          </Button>
          {/* For the session where nobody pressed Start. */}
          <Button onClick={onRecord} variant="outline" className="w-full h-auto py-2.5">
            <ClipboardList size={17} />
            {t("record_session")}
          </Button>
        </>
      )}
    </div>
  );
}
