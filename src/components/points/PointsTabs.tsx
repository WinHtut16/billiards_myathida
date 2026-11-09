"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gift, Inbox, Users } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import type { DictKey } from "@/lib/i18n/dictionary";
import { cn } from "@/lib/utils";

const TABS: { href: string; key: DictKey; icon: typeof Inbox; match: (p: string) => boolean }[] = [
  { href: "/points", key: "ptsadm_tabRequests", icon: Inbox, match: (p) => p === "/points" },
  { href: "/points/rewards", key: "ptsadm_tabRewards", icon: Gift, match: (p) => p.startsWith("/points/rewards") },
  { href: "/points/customers", key: "ptsadm_tabCustomers", icon: Users, match: (p) => p.startsWith("/points/customers") },
];

/**
 * Requests · Rewards · Customers - the hall's points & rewards, the same three
 * areas as futsal's Loyalty section, inside this admin app. Customers see
 * their billiards points at /billiards/account on the hub site.
 */
export function PointsTabs() {
  const { t } = useLang();
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 rounded-xl bg-muted p-1 w-fit max-w-full overflow-x-auto mb-4" aria-label={t("nav_points")}>
      {TABS.map(({ href, key, icon: Icon, match }) => {
        const active = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            prefetch={false}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13.5px] font-semibold whitespace-nowrap",
              active ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Icon size={15} />
            {t(key)}
          </Link>
        );
      })}
    </nav>
  );
}
