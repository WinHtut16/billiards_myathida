"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, type ActionResult } from "@/app/actions/auth";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const { t } = useLang();
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(
    (_prev, formData) => login(formData),
    {}
  );

  return (
    <div>
      <div className="text-[27px] font-bold mb-1.5">{t("login_welcome")}</div>
      <div className="text-muted-foreground text-[15px] mb-6.5">{t("login_sub")}</div>

      <form action={formAction} className="flex flex-col gap-4">
        <div>
          <Label htmlFor="email" className="mb-1.5 text-[13px] font-semibold text-[#4a4d44]">
            {t("email_or_phone")}
          </Label>
          <Input id="email" name="email" type="text" required autoComplete="username" className="h-auto py-3.5" />
        </div>
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <Label htmlFor="password" className="text-[13px] font-semibold text-[#4a4d44]">
              {t("password")}
            </Label>
            <Link href="/forgot-password" className="text-[13px] font-semibold text-primary hover:text-[#245740]">
              {t("forgot")}
            </Link>
          </div>
          <PasswordInput id="password" name="password" required autoComplete="current-password" className="h-auto py-3.5" />
        </div>

        {state.error && <div className="text-sm text-destructive">{state.error}</div>}

        <Button type="submit" disabled={pending} className="w-full h-auto py-3.5 text-[15px] shadow-[0_2px_8px_rgba(47,109,79,.25)]">
          {pending ? "…" : t("signin")}
        </Button>
      </form>
    </div>
  );
}
