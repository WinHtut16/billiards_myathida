"use client";

import { useActionState } from "react";
import { updatePassword, type ActionResult } from "@/app/actions/auth";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";

export function ResetPasswordForm() {
  const { t } = useLang();
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(
    (_prev, formData) => updatePassword(formData),
    {}
  );

  return (
    <div>
      <div className="text-[25px] font-bold mb-1.5">{t("reset_new_password")}</div>
      <div className="text-muted-foreground text-[15px] mb-6 leading-relaxed">{t("reset_new_password_sub")}</div>

      <form action={formAction} className="flex flex-col gap-4">
        <div>
          <Label htmlFor="password" className="mb-1.5 text-[13px] font-semibold text-[#4a4d44]">
            {t("new_password")}
          </Label>
          <PasswordInput id="password" name="password" required minLength={8} autoComplete="new-password" className="h-auto py-3.5" />
        </div>
        <div>
          <Label htmlFor="confirm" className="mb-1.5 text-[13px] font-semibold text-[#4a4d44]">
            {t("confirm_password")}
          </Label>
          <PasswordInput id="confirm" name="confirm" required minLength={8} autoComplete="new-password" className="h-auto py-3.5" />
        </div>

        {state.error && <div className="text-sm text-destructive">{state.error}</div>}

        <Button type="submit" disabled={pending} className="w-full h-auto py-3.5 text-[15px]">
          {pending ? "…" : t("reset_save")}
        </Button>
      </form>
    </div>
  );
}
