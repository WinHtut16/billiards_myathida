"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowLeft, Gift, Pencil, Zap } from "lucide-react";
import { adjustPoints } from "@/app/actions/points";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { fill } from "@/lib/i18n/fill";
import { formatWhen, type LoyaltyCustomer, type LoyaltyTxn } from "@/lib/points";
import { cn } from "@/lib/utils";

/**
 * One customer at the hall: balance, totals, a correction form (reason
 * required, cannot go below 0 - checked in the database, audited) and their
 * billiards points history.
 */
export function CustomerDetail({ customer }: { customer: LoyaltyCustomer }) {
  const { t } = useLang();
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const delta = Number(amount);
  const valid = amount.trim() !== "" && Number.isInteger(delta) && delta !== 0 && reason.trim() !== "";

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await adjustPoints(customer.id, delta, reason);
      if (res.error) {
        setError(res.error);
        return;
      }
      setError(null);
      setAmount("");
      setReason("");
      toast.success(fill(t("ptsadm_adjusted"), { n: res.balance ?? 0 }));
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <Link href="/points/customers" prefetch={false} className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground w-fit">
        <ArrowLeft size={15} />
        {t("ptsadm_backToCustomers")}
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 items-start">
        <div className="flex flex-col gap-4">
          <div className="bg-card border border-border rounded-[14px] p-5">
            <div className="text-[16px] font-bold">{customer.username}</div>
            <div className="text-[13px] text-muted-foreground font-mono">{customer.phone}</div>
            <div className="text-[11.5px] text-muted-foreground mt-1">
              {fill(t("ptsadm_memberSince"), { date: formatWhen(customer.createdAt, false) })}
            </div>
            <div className="mt-4 text-[11px] uppercase tracking-wide text-muted-foreground font-semibold">{t("ptsadm_balance")}</div>
            <div className={cn("text-[34px] font-semibold font-mono leading-tight", customer.balance < 0 && "text-destructive")}>
              {customer.balance.toLocaleString()}
              <span className="text-[13px] text-muted-foreground font-normal ml-1">{t("ptsadm_unit")}</span>
            </div>
            <dl className="grid grid-cols-2 gap-3 mt-4 border-t border-border pt-3 text-[13px]">
              <div>
                <dt className="text-[11px] text-muted-foreground">{t("ptsadm_col_earned")}</dt>
                <dd className="font-semibold font-mono">{customer.earned.toLocaleString()}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-muted-foreground">{t("ptsadm_redeemed")}</dt>
                <dd className="font-semibold font-mono">{customer.redeemed.toLocaleString()}</dd>
              </div>
            </dl>
          </div>

          <form onSubmit={save} className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-3">
            <div className="text-[14px] font-bold">{t("ptsadm_adjustTitle")}</div>
            {error && <div className="text-[13px] text-destructive">{error}</div>}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="adj-amount">{t("ptsadm_adjustAmount")}</Label>
              <Input id="adj-amount" type="number" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="adj-reason">{t("ptsadm_adjustReason")}</Label>
              <Input id="adj-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
            </div>
            <Button type="submit" disabled={!valid || pending}>
              {t("ptsadm_adjustSave")}
            </Button>
          </form>
        </div>

        <section className="bg-card border border-border rounded-[14px] overflow-hidden">
          <h2 className="text-[14px] font-bold m-0 px-4 py-3 border-b border-border">{t("ptsadm_historyHeading")}</h2>
          {customer.transactions.length === 0 ? (
            <div className="px-4 py-10 text-center text-muted-foreground text-[13px]">{t("ptsadm_noTxns")}</div>
          ) : (
            customer.transactions.map((tx) => <TxnRow key={tx.id} tx={tx} />)
          )}
        </section>
      </div>
    </div>
  );
}

function TxnRow({ tx }: { tx: LoyaltyTxn }) {
  const { t } = useLang();
  const Icon = tx.type === "earn" ? Zap : tx.type === "redeem" ? Gift : Pencil;
  const label =
    tx.type === "earn"
      ? t("ptsadm_txn_earn")
      : tx.type === "redeem"
        ? fill(t("ptsadm_txn_redeem"), { reward: tx.rewardName ?? "" })
        : tx.fromSession
          ? t("ptsadm_txn_sessionFix")
          : t("ptsadm_txn_adjustment");

  return (
    <div className="flex items-start gap-3 px-4 py-3 border-b border-border last:border-0">
      <span
        className={cn(
          "w-8 h-8 rounded-lg flex items-center justify-center flex-none",
          tx.type === "redeem" ? "bg-secondary text-primary" : "bg-muted text-muted-foreground"
        )}
      >
        <Icon size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium">{label}</div>
        {tx.note && <div className="text-[12px] text-muted-foreground italic truncate">{tx.note}</div>}
        <div className="text-[11px] text-muted-foreground">{formatWhen(tx.createdAt)}</div>
      </div>
      <span className={cn("text-[14px] font-semibold font-mono flex-none", tx.pointsDelta > 0 ? "text-primary" : "text-destructive")}>
        {tx.pointsDelta > 0 ? "+" : ""}
        {tx.pointsDelta.toLocaleString()}
      </span>
    </div>
  );
}
