"use client";

import { ArrowUpRight, ExternalLink, Users } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/ui/empty-state";
import type { Admin } from "@/lib/types/database";

/**
 * Read-only. Accounts are created and changed in the shared staff area.
 *
 * This page used to create admins itself, and every account it made was
 * broken. Back when billiards was standalone that flow was complete: an Auth
 * user plus a row in `admins` was the whole of an identity. Now all three
 * businesses share one auth.users, the hub's middleware gates every admin
 * route on public.profiles.role, and this page never wrote a profiles row -
 * so the account it produced was bounced off every screen in every system,
 * with "Invalid credentials" as the only clue (it keyed the login on the
 * phone number, which nobody was told to type).
 *
 * Reset-password and remove were moved out for a second reason: they act on
 * the SHARED account. A billiards superadmin resetting the password of
 * someone who also runs futsal would be reaching straight across the
 * isolation the client asked for. Those powers now sit at /admin/staff, where
 * Postgres checks can_manage_app() per business before anything is written.
 *
 * What is left is the honest thing this zone can say: who works this hall.
 */

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

export function AdminsPage({ admins }: { admins: Admin[] }) {
  const { t } = useLang();

  return (
    <div className="max-w-[820px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="text-sm text-muted-foreground mb-4.5">{t("adm_sub")}</div>

      {/*
        A plain <a>, not next/link: this app sets basePath /admin/billiards, so
        Link would rewrite this to /admin/billiards/admin/staff - the
        doubled-path shape that has already 404'd in this zone once.
      */}
      <div className="bg-card border border-border rounded-[14px] p-4 mb-4">
        <p className="text-[13px] text-muted-foreground leading-relaxed">
          {t("adm_managed_note")}
        </p>
        <a
          href="/admin/staff"
          className="inline-flex items-center gap-1.5 mt-2.5 text-[13px] font-semibold text-primary hover:underline"
        >
          {t("adm_managed_link")}
          <ExternalLink size={14} />
        </a>
      </div>

      {admins.length === 0 && (
        // onClick, not href: EmptyState's action link is next/link, and this
        // destination lives on the hub outside this app's basePath — see the
        // plain-<a> comment above.
        <EmptyState
          icon={Users}
          message={t("adm_empty")}
          action={{ label: t("adm_managed_link"), onClick: () => { window.location.href = "/admin/staff"; } }}
        />
      )}

      <div className="flex flex-col gap-2.5">
        {admins.map((a) => {
          const isSup = a.role === "superadmin";
          return (
            <div
              key={a.id}
              className="bg-card border border-border rounded-[14px] p-3.5 px-4 flex items-center gap-3.5 flex-wrap"
            >
              <span
                className={cn(
                  "w-[42px] h-[42px] rounded-full text-white flex items-center justify-center text-sm font-semibold flex-none",
                  isSup ? "bg-[var(--brand-deep)]" : "bg-muted-foreground",
                )}
              >
                {initials(a.full_name)}
              </span>
              <div className="flex-1 basis-[150px] min-w-0">
                <div className="text-[15px] font-semibold">{a.full_name}</div>
                {a.phone && (
                  <div className="text-[11.5px] text-muted-foreground font-mono">{a.phone}</div>
                )}
              </div>
              <span
                className={cn(
                  "text-[11.5px] font-semibold px-2.5 py-1 rounded-full flex-none",
                  isSup ? "bg-secondary text-primary" : "bg-muted text-muted-foreground"
                )}
              >
                {isSup ? t("adm_super") : t("adm_admin")}
              </span>
              <a
                href={`/admin/staff/${a.id}`}
                className="inline-flex items-center gap-1.5 h-[34px] px-2.5 rounded-[9px] border border-secondary bg-secondary text-primary text-[12.5px] font-semibold flex-none"
              >
                {t("adm_manage")}
                <ArrowUpRight size={14} />
              </a>
            </div>
          );
        })}
      </div>
    </div>
  );
}
