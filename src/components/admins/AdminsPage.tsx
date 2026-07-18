"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, KeyRound } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { toggleAdminActive } from "@/app/actions/admins";
import { Button } from "@/components/ui/button";
import { CreateAdminModal } from "@/components/admins/CreateAdminModal";
import { ResetAdminPasswordModal } from "@/components/admins/ResetAdminPasswordModal";
import { cn } from "@/lib/utils";
import type { Admin } from "@/lib/types/database";

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
}

export function AdminsPage({ admins, currentAdminId }: { admins: Admin[]; currentAdminId: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<Admin | null>(null);
  const [pending, startTransition] = useTransition();

  function handleToggle(id: string, nextActive: boolean) {
    startTransition(async () => {
      const result = await toggleAdminActive(id, nextActive);
      if (result.error) toast.error(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="max-w-[820px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex items-center justify-between gap-2.5 mb-4.5">
        <div className="text-sm text-muted-foreground">{t("adm_sub")}</div>
        <Button onClick={() => setCreateOpen(true)} className="h-auto py-2.5 px-4">
          <Plus size={18} />
          {t("adm_create")}
        </Button>
      </div>

      <div className="flex flex-col gap-2.5">
        {admins.map((a) => {
          const isSup = a.role === "superadmin";
          const isSelf = a.id === currentAdminId;
          return (
            <div key={a.id} className="bg-card border border-border rounded-[14px] p-3.5 px-4 flex items-center gap-3.5 flex-wrap">
              <span
                className="w-[42px] h-[42px] rounded-full text-white flex items-center justify-center text-sm font-semibold flex-none"
                style={{ background: isSup ? "#234a38" : "#8a8d82" }}
              >
                {initials(a.full_name)}
              </span>
              <div className="flex-1 basis-[150px] min-w-0">
                <div className="text-[15px] font-semibold">{a.full_name}</div>
                {a.phone && <div className="text-[11.5px] text-muted-foreground font-mono">{a.phone}</div>}
              </div>
              <span
                className={cn(
                  "text-[11.5px] font-semibold px-2.5 py-1 rounded-full flex-none",
                  isSup ? "bg-[#e6f0ea] text-primary" : "bg-[#f0efe9] text-muted-foreground"
                )}
              >
                {isSup ? t("adm_super") : t("adm_admin")}
              </span>
              <span
                className={cn(
                  "text-[11.5px] font-semibold px-2.5 py-1 rounded-full flex-none",
                  a.is_active ? "bg-secondary text-primary" : "bg-[#f6e0dc] text-destructive"
                )}
              >
                {a.is_active ? t("adm_active") : t("adm_disabled")}
              </span>
              <div className="flex gap-1.5 flex-none">
                {!isSelf && (
                  <button
                    onClick={() => setResetTarget(a)}
                    disabled={pending}
                    className="inline-flex items-center gap-1.5 h-[34px] px-2.5 rounded-[9px] border border-[#cfe0d6] bg-secondary text-primary text-[12.5px] font-semibold cursor-pointer"
                  >
                    <KeyRound size={14} />
                    {t("reset_password")}
                  </button>
                )}
                {!isSelf && (
                  <button
                    onClick={() => handleToggle(a.id, !a.is_active)}
                    disabled={pending}
                    className={cn(
                      "h-[34px] px-3 rounded-[9px] border text-[12.5px] font-semibold cursor-pointer",
                      a.is_active ? "border-[#e7cfc9] bg-[#fbeeec] text-destructive" : "border-[#cfe0d6] bg-secondary text-primary"
                    )}
                  >
                    {a.is_active ? t("adm_disable") : t("adm_enable")}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <CreateAdminModal open={createOpen} onOpenChange={setCreateOpen} />
      {resetTarget && (
        <ResetAdminPasswordModal
          open={!!resetTarget}
          onOpenChange={(open) => !open && setResetTarget(null)}
          adminId={resetTarget.id}
          adminName={resetTarget.full_name}
        />
      )}
    </div>
  );
}
