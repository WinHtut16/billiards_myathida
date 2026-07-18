"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";
import { resetAdminPassword } from "@/app/actions/admins";
import { useLang } from "@/lib/i18n/LanguageProvider";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";

export function ResetAdminPasswordModal({
  open,
  onOpenChange,
  adminId,
  adminName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adminId: string;
  adminName: string;
}) {
  const { t } = useLang();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();

  function handleOpenChange(next: boolean) {
    if (!next) setError(undefined);
    onOpenChange(next);
  }

  function handleSubmit(formData: FormData) {
    const password = String(formData.get("password") ?? "");
    startTransition(async () => {
      const result = await resetAdminPassword(adminId, password);
      if (result.error) {
        setError(result.error);
        return;
      }
      toast.success(t("toast_saved"));
      handleOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle>{t("reset_password_title")}</DialogTitle>
          <DialogDescription>{adminName}</DialogDescription>
        </DialogHeader>
        <form action={handleSubmit} className="flex flex-col gap-3.5">
          <div className="text-xs text-muted-foreground">{t("reset_password_hint")}</div>
          <div>
            <Label htmlFor="reset_password" className="mb-1.5 text-[12.5px] font-semibold text-[#4a4d44]">
              {t("new_password")}
            </Label>
            <PasswordInput id="reset_password" name="password" required minLength={8} autoComplete="new-password" />
          </div>

          {error && <div className="text-sm text-destructive">{error}</div>}

          <Button type="submit" disabled={pending} className="w-full h-auto py-3 mt-1">
            <KeyRound size={16} />
            {t("reset_password")}
          </Button>
          <Button type="button" variant="ghost" onClick={() => handleOpenChange(false)} className="w-full h-auto py-2.5 text-muted-foreground">
            {t("cancel")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
