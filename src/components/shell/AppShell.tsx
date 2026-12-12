"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { LayoutGrid, Coffee, BarChart3, Users, Settings, LogOut, ChevronLeft, Database, Grid2x2, ScrollText, MoreHorizontal, User, Tag, Star } from "lucide-react";
import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { LangToggleButton } from "@/components/shell/LangToggleButton";
import { logout } from "@/app/actions/auth";
import { cn } from "@/lib/utils";
import type { DictKey } from "@/lib/i18n/dictionary";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { usePendingPoints } from "@/lib/hooks/usePendingPoints";

interface NavItem {
  href: string;
  labelKey: DictKey;
  icon: typeof LayoutGrid;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", labelKey: "nav_dashboard", icon: LayoutGrid },
  { href: "/menu", labelKey: "nav_menu", icon: Coffee },
  { href: "/reports", labelKey: "nav_reports", icon: BarChart3 },
  { href: "/points", labelKey: "nav_points", icon: Star },
];

const SUPERADMIN_NAV_ITEMS: NavItem[] = [
  { href: "/pricing", labelKey: "nav_pricing", icon: Tag },
  { href: "/admins", labelKey: "nav_admins", icon: Users },
  { href: "/settings", labelKey: "nav_settings", icon: Settings },
  { href: "/export", labelKey: "nav_export", icon: Database },
];

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function AppShell({
  fullName,
  role,
  businessName,
  children,
}: {
  fullName: string;
  role: "superadmin" | "admin";
  businessName: string;
  children: ReactNode;
}) {
  const { t } = useLang();
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  const navItems = role === "superadmin" ? [...NAV_ITEMS, ...SUPERADMIN_NAV_ITEMS] : NAV_ITEMS;
  const pendingPoints = usePendingPoints();

  const activeTopLevel =
    pathname.startsWith("/session") ? "/dashboard" : navItems.find((n) => pathname.startsWith(n.href))?.href;

  const titleMap: Record<string, string> = {
    "/dashboard": t("nav_dashboard"),
    "/menu": t("nav_menu"),
    "/reports": t("nav_reports"),
    "/admins": t("nav_admins"),
    "/settings": t("nav_settings"),
    "/account": t("nav_account"),
    "/export": t("nav_export"),
  };
  const isSessionRoute = pathname.startsWith("/session");
  const pageTitle = isSessionRoute
    ? ""
    : titleMap[pathname] ?? (pathname.startsWith("/points") ? t("nav_points") : "");

  return (
    <div className="flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-[250px] flex-none bg-sidebar text-sidebar-foreground flex-col p-3.5 sticky top-0 h-screen">
        <div className="px-2.5 pt-1.5 pb-4.5 flex items-center gap-2.5">
          <Image
            src="/cuex/icon.jpg"
            alt=""
            width={40}
            height={40}
            unoptimized
            className="size-10 flex-none rounded-lg"
          />
          <div className="min-w-0">
            <div className="text-[17px] font-bold leading-tight">{businessName}</div>
            <div className="text-[11px] tracking-[0.12em] uppercase text-sidebar-muted font-semibold mt-0.5">
              {t("brandTag")}
            </div>
          </div>
        </div>
        <nav className="flex flex-col gap-0.5">
          {navItems.map((item) => {
            const active = activeTopLevel === item.href;
            const Icon = item.icon;
            return (
              <Link
                // Dashboard is the one route staff bounce off constantly
                // (every session screen back-chevron lands here, and it's
                // the landing page), so it's worth the extra bandwidth to
                // keep it prefetched. Every other destination stays cold.
                prefetch={item.href === "/dashboard"}
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex items-center gap-3 w-full text-left rounded-[11px] px-3 py-2.5 text-[14.5px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground before:absolute before:left-0 before:inset-y-2 before:w-[3px] before:rounded-full before:bg-brand-gold"
                    : "text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground"
                )}
              >
                <Icon size={20} className={active ? "text-brand-gold" : undefined} />
                <span>{t(item.labelKey)}</span>
                {item.href === "/points" && pendingPoints ? <PendingBadge count={pendingPoints} /> : null}
              </Link>
            );
          })}
        </nav>
        <div className="flex-1" />
        {/*
          A way out of this zone. Billiards had sign-out but no route back to
          the portal, so an admin who also runs futsal or the game shop had to
          edit the address bar.

          A plain <a>, not next/link: this app sets basePath /admin/billiards,
          and Link would rewrite /admin/apps to /admin/billiards/admin/apps -
          the doubled-path shape that already 404'd here once.
        */}
        {/* Superadmins only, and pre-filtered to this hall: a billiards
            superadmin can only see billiards rows anyway (the audit_log select
            policy is can_manage_app), so landing on an unfiltered log would
            just look like the filter was broken. Plain <a> for the same
            basePath reason as the link below it. */}
        {role === "superadmin" && (
          <a
            href="/admin/audit?app=billiards"
            className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <ScrollText size={17} />
            {t("nav_audit")}
          </a>
        )}
        <a
          href="/admin/apps"
          className="flex items-center gap-2.5 px-2.5 py-2 mb-1 rounded-lg text-[13px] text-sidebar-muted hover:bg-sidebar-accent hover:text-sidebar-foreground outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <Grid2x2 size={17} />
          {t("nav_all_businesses")}
        </a>
        <LangToggleButton variant="block" className="mb-2.5" />
        <div className="flex items-center gap-2.5 p-2.5 border-t border-sidebar-border mt-0.5">
          <Link prefetch={false} href="/account" className="flex items-center gap-2.5 min-w-0 flex-1 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
            <span className="w-9 h-9 rounded-full bg-brand-gold text-brand-gold-foreground flex items-center justify-center text-[13px] font-semibold flex-none">
              {initials(fullName)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[13.5px] font-semibold truncate">{fullName}</div>
              <div className="text-[11.5px] text-sidebar-muted">
                {role === "superadmin" ? t("adm_super") : t("adm_admin")}
              </div>
            </div>
          </Link>
          <form action={logout}>
            <button title={t("logout")} className="bg-transparent border-none cursor-pointer text-sidebar-muted hover:text-sidebar-foreground rounded-lg p-1.5 inline-flex outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
              <LogOut size={19} />
            </button>
          </form>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header — h-[var(--topbar-h)]: same 56px as the hub and the game
            shop. See DESIGN.md. */}
        <header className="h-[var(--topbar-h)] flex-none flex items-center gap-3 px-4 border-b border-border bg-card sticky top-0 z-[var(--z-sticky)]">
          {isSessionRoute && (
            <Link
              // The one nav a staff member takes every single checkout: back
              // out of the session screen to the dashboard. Keep it warm.
              prefetch={true}
              href="/dashboard"
              className="bg-background border border-border rounded-[10px] w-[38px] h-[38px] inline-flex items-center justify-center flex-none"
            >
              <ChevronLeft size={20} />
            </Link>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[17px] font-bold truncate">{pageTitle}</div>
            <div className="md:hidden flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <Image
                src="/cuex/icon.jpg"
                alt=""
                width={16}
                height={16}
                unoptimized
                className="size-4 flex-none rounded-[4px]"
              />
              <span className="truncate">{businessName}</span>
            </div>
          </div>
          <div className="md:hidden">
            <LangToggleButton variant="compact" />
          </div>
          <Link
            prefetch={false}
            href="/account"
            className="w-[38px] h-[38px] rounded-full bg-primary text-primary-foreground flex items-center justify-center text-[13px] font-semibold flex-none"
          >
            {initials(fullName)}
          </Link>
        </header>

        <main className="flex-1 overflow-y-auto p-4 md:p-[26px_30px]">
          {children}
          <div className="h-[calc(var(--bottomnav-h)+env(safe-area-inset-bottom))] md:hidden" />
        </main>
      </div>

      {/* Mobile bottom nav — the 3 daily destinations, same for both roles.
          Superadmin-only items, account, audit, business switcher and
          language all live in the More sheet instead — see DESIGN.md's
          "max 5 tabs, 4 primary + More" rule. */}
      <nav
        className="md:hidden fixed left-0 right-0 bottom-0 bg-sidebar flex z-[var(--z-nav)] pb-[env(safe-area-inset-bottom)]"
        style={{ height: "var(--bottomnav-h)" }}
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTopLevel === item.href;
          const Icon = item.icon;
          return (
            <Link
              prefetch={item.href === "/dashboard"}
              key={item.href}
              href={item.href}
              className={cn(
                "flex-1 flex flex-col items-center justify-center gap-0.5 border-none bg-transparent py-2 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset",
                active ? "text-brand-gold" : "text-sidebar-muted"
              )}
            >
              <span className="relative">
                <Icon size={20} />
                {item.href === "/points" && pendingPoints ? (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-gold text-brand-gold-foreground text-[10px] font-bold leading-4 text-center">
                    {pendingPoints > 99 ? "99+" : pendingPoints}
                  </span>
                ) : null}
              </span>
              <span className="text-[10.5px] font-semibold">{t(item.labelKey).split(" ")[0]}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMore(true)}
          className={cn(
            "flex-1 flex flex-col items-center justify-center gap-0.5 border-none bg-transparent py-2 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset",
            more ? "text-brand-gold" : "text-sidebar-muted"
          )}
        >
          <MoreHorizontal size={20} />
          <span className="text-[10.5px] font-semibold">{t("nav_more")}</span>
        </button>
      </nav>

      {/* "More" sheet — sidebar footer contents, for phones. */}
      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="rounded-t-3xl max-h-[80vh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{t("nav_more")}</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-4 flex flex-col gap-0.5">
            {role === "superadmin" &&
              SUPERADMIN_NAV_ITEMS.map((item) => {
                const active = activeTopLevel === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    prefetch={false}
                    key={item.href}
                    href={item.href}
                    onClick={() => setMore(false)}
                    className={cn(
                      "flex items-center gap-3 w-full rounded-[11px] px-3 py-2.5 text-[14.5px] font-semibold",
                      active ? "bg-secondary text-primary" : "text-foreground hover:bg-muted"
                    )}
                  >
                    <Icon size={20} className={active ? "text-primary" : "text-muted-foreground"} />
                    <span>{t(item.labelKey)}</span>
                  </Link>
                );
              })}
            <Link
              prefetch={false}
              href="/account"
              onClick={() => setMore(false)}
              className="flex items-center gap-3 w-full rounded-[11px] px-3 py-2.5 text-[14.5px] font-semibold text-foreground hover:bg-muted"
            >
              <User size={20} className="text-muted-foreground" />
              <span>{t("nav_account")}</span>
            </Link>
            {role === "superadmin" && (
              <a
                href="/admin/audit?app=billiards"
                className="flex items-center gap-3 w-full rounded-[11px] px-3 py-2.5 text-[14.5px] font-semibold text-foreground hover:bg-muted"
              >
                <ScrollText size={20} className="text-muted-foreground" />
                <span>{t("nav_audit")}</span>
              </a>
            )}
            <a
              href="/admin/apps"
              className="flex items-center gap-3 w-full rounded-[11px] px-3 py-2.5 text-[14.5px] font-semibold text-foreground hover:bg-muted"
            >
              <Grid2x2 size={20} className="text-muted-foreground" />
              <span>{t("nav_all_businesses")}</span>
            </a>
            <div className="mt-1.5 pt-2.5 border-t border-border flex items-center justify-between gap-3 px-3">
              <LangToggleButton variant="compact" />
              <form action={logout}>
                <button title={t("logout")} className="bg-transparent border-none cursor-pointer text-muted-foreground p-1.5 inline-flex items-center gap-1.5 text-[13px] font-semibold">
                  <LogOut size={17} />
                  {t("logout")}
                </button>
              </form>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Gold count pill on the Points nav item (pending reward requests). */
function PendingBadge({ count }: { count: number }) {
  return (
    <span
      className="ml-auto min-w-[22px] rounded-full bg-brand-gold px-1.5 py-px text-center text-[11px] font-bold text-brand-gold-foreground"
      aria-label={`${count} pending`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
