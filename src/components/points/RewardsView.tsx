"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Gift, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { deleteReward, setRewardActive } from "@/app/actions/points";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { fill } from "@/lib/i18n/fill";
import type { LoyaltyReward } from "@/lib/points";
import { cn } from "@/lib/utils";

/**
 * The hall's rewards. Any admin switches one on or off; only an owner adds,
 * edits or deletes (the database refuses anyone else).
 */
export function RewardsView({ rewards, isOwner }: { rewards: LoyaltyReward[]; isOwner: boolean }) {
  const { t, lang } = useLang();
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<LoyaltyReward | null>(null);
  const [, start] = useTransition();

  const name = (r: LoyaltyReward) => (lang === "my" && r.nameMy) || r.name;
  const desc = (r: LoyaltyReward) => (lang === "my" && r.descriptionMy) || r.description;

  const toggle = (r: LoyaltyReward) =>
    start(async () => {
      setBusy(r.id);
      const res = await setRewardActive(r.id, !r.isActive);
      setBusy(null);
      if (res.error) toast.error(res.error);
    });

  const sections = [
    { key: "ptsadm_on" as const, items: rewards.filter((r) => r.isActive) },
    { key: "ptsadm_off" as const, items: rewards.filter((r) => !r.isActive) },
  ].filter((s) => s.items.length > 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12.5px] text-muted-foreground m-0">{isOwner ? "" : t("ptsadm_ownerOnly")}</p>
        {isOwner && (
          <Button render={<Link href="/points/rewards/new" prefetch={false} />}>
            <Plus />
            {t("ptsadm_newReward")}
          </Button>
        )}
      </div>

      {sections.length === 0 ? (
        <EmptyState icon={Gift} message={t("ptsadm_noRewards")} />
      ) : (
        sections.map((s) => (
          <section key={s.key}>
            <h2 className="text-[11px] uppercase tracking-wide text-muted-foreground font-semibold mb-2">{t(s.key)}</h2>
            <div className="bg-card border border-border rounded-[14px] overflow-hidden">
              {s.items.map((r) => (
                <div
                  key={r.id}
                  className={cn(
                    "flex flex-wrap items-center gap-3 px-4 py-3.5 border-b border-border last:border-0",
                    !r.isActive && "opacity-60"
                  )}
                >
                  <span className="w-9 h-9 rounded-lg bg-secondary text-primary flex items-center justify-center flex-none">
                    <Gift size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14px] font-semibold truncate">{name(r)}</div>
                    {desc(r) && <div className="text-[12px] text-muted-foreground truncate">{desc(r)}</div>}
                  </div>
                  <div className="flex items-center gap-2 flex-none">
                    <Badge variant="secondary" className="font-mono">
                      {r.pointsCost.toLocaleString()} {t("ptsadm_unit")}
                    </Badge>
                    <span className="text-[12px] text-muted-foreground w-[84px] text-right">
                      {r.stock === null ? t("ptsadm_unlimited") : fill(t("ptsadm_stockLeft"), { n: r.stock })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 flex-none">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => toggle(r)}
                      disabled={busy !== null}
                      aria-label={r.isActive ? t("ptsadm_off") : t("ptsadm_on")}
                      title={r.isActive ? t("ptsadm_off") : t("ptsadm_on")}
                    >
                      <Power className={r.isActive ? "text-primary" : "text-muted-foreground"} />
                    </Button>
                    {isOwner && (
                      <>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={t("ptsadm_edit")}
                          title={t("ptsadm_edit")}
                          render={<Link href={`/points/rewards/${r.id}`} prefetch={false} />}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => setDeleting(r)}
                          disabled={busy !== null}
                          aria-label={t("ptsadm_delete")}
                          title={t("ptsadm_delete")}
                        >
                          <Trash2 className="text-destructive" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("ptsadm_deleteTitle")}
        description={fill(t("ptsadm_deleteMessage"), { name: deleting ? name(deleting) : "" })}
        confirmLabel={t("ptsadm_delete")}
        onConfirm={async () => {
          if (!deleting) return;
          const res = await deleteReward(deleting.id);
          if (res.error) return res;
          setDeleting(null);
        }}
      />
    </div>
  );
}
