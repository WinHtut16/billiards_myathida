"use client";

import Link from "next/link";
import { ChevronRight, Search, Users } from "lucide-react";
import { FindCustomer } from "@/components/points/FindCustomer";
import { EmptyState } from "@/components/ui/empty-state";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { fill } from "@/lib/i18n/fill";
import { formatWhen, type LoyaltyCustomerRow } from "@/lib/points";
import { cn } from "@/lib/utils";

/**
 * Customers with billiards points, most recent activity first - futsal's
 * Customers page scoped to this hall. Search is a plain GET form (?q=),
 * paging plain links (?page=), so it all renders on the server.
 */
export function CustomersView({
  rows,
  total,
  page,
  pageSize,
  search,
}: {
  rows: LoyaltyCustomerRow[];
  total: number;
  page: number;
  pageSize: number;
  search: string;
}) {
  const { t } = useLang();
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const href = (p: number) =>
    `/points/customers?${new URLSearchParams({ ...(search ? { q: search } : {}), page: String(p) })}`;

  return (
    <div className="flex flex-col gap-4">
      <FindCustomer />

      <form method="get" className="relative max-w-[460px]">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          name="q"
          defaultValue={search}
          placeholder={t("ptsadm_search")}
          className="w-full rounded-lg border border-border bg-card pl-9 pr-3 py-2.5 text-[13.5px] outline-none focus:border-primary"
        />
      </form>

      {rows.length === 0 ? (
        <EmptyState icon={Users} message={t("ptsadm_noCustomers")} />
      ) : (
        <div className="bg-card border border-border rounded-[14px] overflow-hidden">
          <div className="hidden md:grid grid-cols-[2fr_.9fr_.9fr_1.3fr_24px] gap-3 px-4 py-3 border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground font-semibold">
            <span>{t("ptsadm_col_customer")}</span>
            <span className="text-right">{t("ptsadm_col_balance")}</span>
            <span className="text-right">{t("ptsadm_col_earned")}</span>
            <span className="text-right">{t("ptsadm_col_last")}</span>
            <span />
          </div>
          {rows.map((c) => (
            <Link
              key={c.id}
              href={`/points/customers/${c.id}`}
              prefetch={false}
              className="flex items-center gap-3 px-4 py-3 md:grid md:grid-cols-[2fr_.9fr_.9fr_1.3fr_24px] border-b border-border last:border-0 hover:bg-muted"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-semibold truncate">{c.username}</span>
                <span className="block text-[12px] text-muted-foreground font-mono">{c.phone}</span>
              </span>
              <span className={cn("text-[14px] font-semibold font-mono md:text-right", c.balance < 0 && "text-destructive")}>
                {c.balance.toLocaleString()} <span className="text-[11px] text-muted-foreground font-normal">{t("ptsadm_unit")}</span>
              </span>
              <span className="hidden md:block text-[13px] font-mono text-right text-muted-foreground">{c.earned.toLocaleString()}</span>
              <span className="hidden md:block text-[12px] text-right text-muted-foreground">
                {c.lastActivity ? formatWhen(c.lastActivity) : "—"}
              </span>
              <ChevronRight size={16} className="text-muted-foreground flex-none" />
            </Link>
          ))}
        </div>
      )}

      {total > pageSize && (
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <span className="text-muted-foreground">{fill(t("ptsadm_showing"), { from, to, total })}</span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link href={href(page - 1)} prefetch={false} className="border border-border rounded-lg px-3 py-1.5 font-semibold hover:bg-muted">
                {t("ptsadm_prev")}
              </Link>
            )}
            {to < total && (
              <Link href={href(page + 1)} prefetch={false} className="border border-border rounded-lg px-3 py-1.5 font-semibold hover:bg-muted">
                {t("ptsadm_next")}
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
