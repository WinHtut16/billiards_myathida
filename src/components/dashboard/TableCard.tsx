"use client";

import { Play, ArrowUpRight, Coffee, AlertTriangle } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatClock } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { OrderItem, PoolTable, Session } from "@/lib/types/database";
import { cn } from "@/lib/utils";
import { STALE_SESSION_MINUTES } from "@/lib/session/stale";

type ActiveSession = Session & { order_items: OrderItem[] };

export function TableCard({
  table,
  session,
  elapsedMs,
  estimate,
  orderCount,
  onStart,
  starting,
  onOpen,
}: {
  table: PoolTable;
  session?: ActiveSession;
  elapsedMs: number;
  estimate: string;
  orderCount: number;
  onStart: () => void;
  starting?: boolean;
  onOpen: () => void;
}) {
  const { t } = useLang();
  const isActive = !!session;
  const isStale = isActive && elapsedMs >= STALE_SESSION_MINUTES * 60000;

  return (
    <div
      className={cn(
        "border border-border rounded-2xl bg-card p-[18px] flex flex-col gap-3",
        isActive && "shadow-[0_1px_3px_rgba(35,74,56,0.08)]"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-[17px] font-bold">{table.name}</div>
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
            isActive ? "bg-secondary text-primary" : "bg-muted text-muted-foreground"
          )}
        >
          <span
            className={cn("w-[7px] h-[7px] rounded-full", isActive ? "bg-primary animate-pulse" : "bg-muted-foreground")}
          />
          {isActive ? t("status_active") : t("status_idle")}
        </span>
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
        <div className="py-4.5 pb-5.5 text-muted-foreground text-[13.5px]">{t("dash_free_hint")}</div>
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
        <Button onClick={onStart} loading={starting} className="w-full h-auto py-3 shadow-[0_2px_8px_rgba(47,109,79,.22)]">
          <Play size={18} />
          {t("start")}
        </Button>
      )}
    </div>
  );
}
