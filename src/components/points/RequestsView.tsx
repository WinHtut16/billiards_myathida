"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Gift, Inbox, Trash2, X } from "lucide-react";
import { clearHistory, resolveRequest } from "@/app/actions/points";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { fill } from "@/lib/i18n/fill";
import { useAutoRefresh } from "@/lib/hooks/useAutoRefresh";
import { formatWhen, type LoyaltyRequest } from "@/lib/points";
import { cn } from "@/lib/utils";

/**
 * Reward requests customers sent from /billiards/account. Approving deducts
 * the cost from their BILLIARDS balance and one from stock, in one database
 * step that re-checks both - two staff cannot approve the same points twice.
 */
export function RequestsView({
  pending,
  history,
  isOwner,
}: {
  pending: LoyaltyRequest[];
  history: LoyaltyRequest[];
  isOwner: boolean;
}) {
  const { t, lang } = useLang();
  const [busy, setBusy] = useState<string | null>(null);
  const [declining, setDeclining] = useState<LoyaltyRequest | null>(null);
  const [clearing, setClearing] = useState(false);
  const [, start] = useTransition();

  // A request can arrive while this screen is open.
  useAutoRefresh(30_000);

  const rewardName = (r: LoyaltyRequest) => (lang === "my" && r.reward.nameMy) || r.reward.name;

  const approve = (r: LoyaltyRequest) =>
    start(async () => {
      setBusy(r.id);
      const res = await resolveRequest(r.id, "approve");
      setBusy(null);
      if (res.error) toast.error(res.error);
      else toast.success(t("ptsadm_status_approved"));
    });

  return (
    <div className="flex flex-col gap-5">
      <section>
        <h2 className="text-[14px] font-bold mb-2.5 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-warning animate-pulse" />
          {t("ptsadm_pendingTitle")}
        </h2>
        {pending.length === 0 ? (
          <EmptyState icon={Inbox} message={t("ptsadm_noPending")} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {pending.map((r) => {
              const short = r.customer.balance < r.pointsCost;
              return (
                <div key={r.id} className="bg-card border border-border rounded-[14px] p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold truncate">{r.customer.username}</div>
                      <div className="text-[12px] text-muted-foreground font-mono">{r.customer.phone}</div>
                    </div>
                    <span className="text-[11px] text-muted-foreground flex-none">{formatWhen(r.requestedAt)}</span>
                  </div>
                  <div className="flex items-center gap-2.5 rounded-lg bg-muted px-3 py-2.5">
                    <Gift size={16} className="text-primary flex-none" />
                    <span className="text-[13.5px] font-medium flex-1 min-w-0 truncate">{rewardName(r)}</span>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-[13px]">
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold">{t("ptsadm_cost")}</dt>
                      <dd className="font-mono font-semibold">
                        {r.pointsCost.toLocaleString()} {t("ptsadm_unit")}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold">{t("ptsadm_balance")}</dt>
                      <dd className={cn("font-mono font-semibold", short && "text-destructive")}>
                        {r.customer.balance.toLocaleString()} {t("ptsadm_unit")}
                      </dd>
                    </div>
                  </dl>
                  <div className="flex gap-2">
                    <Button className="flex-1" disabled={busy !== null} onClick={() => approve(r)}>
                      <Check />
                      {t("ptsadm_approve")}
                    </Button>
                    <Button variant="outline" disabled={busy !== null} onClick={() => setDeclining(r)}>
                      <X />
                      {t("ptsadm_decline")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="bg-card border border-border rounded-[14px] overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border">
          <h2 className="text-[14px] font-bold m-0">{t("ptsadm_historyTitle")}</h2>
          {isOwner && history.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setClearing(true)}>
              <Trash2 />
              {t("ptsadm_clearHistory")}
            </Button>
          )}
        </div>
        {history.length === 0 ? (
          <div className="px-4 py-10 text-center text-muted-foreground text-[13px]">{t("ptsadm_noHistory")}</div>
        ) : (
          history.map((r) => (
            <div
              key={r.id}
              className="flex flex-col gap-1 px-4 py-3 md:grid md:grid-cols-[1.4fr_1.2fr_.8fr_.9fr_1.1fr] md:items-center md:gap-3 border-b border-border last:border-0 text-[13px]"
            >
              <span className="font-medium truncate">{rewardName(r)}</span>
              <span className="text-muted-foreground truncate">{r.customer.username}</span>
              <span className="font-mono md:text-right">
                {r.pointsCost.toLocaleString()} {t("ptsadm_unit")}
              </span>
              <span className="md:justify-self-center">
                <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"}>
                  {t(
                    r.status === "rejected"
                      ? "ptsadm_status_rejected"
                      : r.status === "cancelled"
                        ? "ptsadm_status_cancelled"
                        : "ptsadm_status_approved"
                  )}
                </Badge>
              </span>
              <span className="text-[11.5px] text-muted-foreground md:text-right">{formatWhen(r.resolvedAt ?? r.requestedAt)}</span>
            </div>
          ))
        )}
      </section>

      <ConfirmDialog
        open={declining !== null}
        onOpenChange={(o) => !o && setDeclining(null)}
        title={t("ptsadm_declineTitle")}
        description={fill(t("ptsadm_declineMessage"), { name: declining?.customer.username ?? "" })}
        confirmLabel={t("ptsadm_decline")}
        onConfirm={async () => {
          if (!declining) return;
          const res = await resolveRequest(declining.id, "reject");
          if (res.error) return res;
          toast.success(t("ptsadm_status_rejected"));
          setDeclining(null);
        }}
      />
      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        title={t("ptsadm_clearTitle")}
        description={fill(t("ptsadm_clearMessage"), { n: history.length })}
        confirmLabel={t("ptsadm_clearHistory")}
        onConfirm={async () => {
          const res = await clearHistory(history.map((h) => h.id));
          if (res.error) return res;
          setClearing(false);
        }}
      />
    </div>
  );
}
