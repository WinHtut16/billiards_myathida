"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import { createAdmin } from "@/app/actions/admins";
import { useLang } from "@/lib/i18n/LanguageProvider";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CreateAdminModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLang();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [tempPassword, setTempPassword] = useState<string>();

  function handleOpenChange(next: boolean) {
    if (!next) {
      setError(undefined);
      setTempPassword(undefined);
    }
    onOpenChange(next);
  }

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      const result = await createAdmin(formData);
      if (result.error) {
        setError(result.error);
        return;
      }
      setError(undefined);
      setTempPassword(result.tempPassword ?? "");
      toast.success(t("toast_admin"));
      router.refresh();
    });
  }

  function copyPassword() {
    if (!tempPassword) return;
    navigator.clipboard.writeText(tempPassword);
    toast.success(t("copied"));
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        {tempPassword !== undefined ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("temp_password_title")}</DialogTitle>
            </DialogHeader>
            <div className="text-[13px] text-muted-foreground">{t("temp_password_hint")}</div>
            <div className="flex items-center gap-2.5 bg-secondary rounded-[10px] px-3.5 py-3">
              <span className="flex-1 font-mono text-[15px] font-semibold tracking-wide">{tempPassword}</span>
              <button
                type="button"
                onClick={copyPassword}
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[#cfe0d6] bg-card text-primary text-xs font-semibold cursor-pointer"
              >
                <Copy size={13} />
                {t("copy")}
              </button>
            </div>
            <Button type="button" onClick={() => handleOpenChange(false)} className="w-full h-auto py-3 mt-1">
              {t("done")}
            </Button>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("adm_create_title")}</DialogTitle>
            </DialogHeader>
            <form action={handleSubmit} className="flex flex-col gap-3.5">
              <div>
                <Label htmlFor="name_en" className="mb-1.5 text-[12.5px] font-semibold text-[#4a4d44]">
                  {t("name")}
                </Label>
                <Input id="name_en" name="name_en" required />
              </div>
              <div>
                <Label htmlFor="phone" className="mb-1.5 text-[12.5px] font-semibold text-[#4a4d44]">
                  {t("phone")}
                </Label>
                <Input id="phone" name="phone" type="tel" placeholder={t("phone_ph")} required />
              </div>

              <div className="mt-1 p-2.5 px-3.5 bg-secondary rounded-[10px] text-xs text-[#5a6b60] leading-relaxed">
                {t("adm_invite_hint")}
              </div>

              {error && <div className="text-sm text-destructive">{error}</div>}

              <Button type="submit" disabled={pending} className="w-full h-auto py-3 mt-1">
                {t("adm_create")}
              </Button>
              <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)} className="w-full h-auto py-2.5 text-muted-foreground">
                {t("cancel")}
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
