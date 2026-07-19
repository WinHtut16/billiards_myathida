"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { requestPasswordReset, type ActionResult } from "@/app/actions/auth";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ForgotPasswordForm() {
  const { t } = useLang();
  const [state, formAction, pending] = useActionState<ActionResult & { sent?: boolean }, FormData>(
    async (_prev, formData) => {
      const result = await requestPasswordReset(formData);
      return { ...result, sent: !result.error };
    },
    {}
  );

  if (state.sent) {
    return (
      <div className="text-center">
        <div className="w-14 h-14 rounded-full bg-[#e6f0ea] text-primary flex items-center justify-center mx-auto mb-4.5">
          <CheckCircle2 size={26} />
        </div>
        <div className="text-[23px] font-bold mb-2">{t("reset_sent")}</div>
        <div className="text-muted-foreground text-[15px] mb-6.5 leading-relaxed">{t("reset_sent_sub")}</div>
        <Button render={<Link href="/login" />} className="w-full h-auto py-3.5 text-[15px]">
          {t("back_login")}
        </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="text-[25px] font-bold mb-1.5">{t("forgot_title")}</div>
      <div className="text-muted-foreground text-[15px] mb-3 leading-relaxed">{t("forgot_sub")}</div>
      <div className="bg-secondary text-[13px] text-[#4a4d44] rounded-[10px] p-3 px-3.5 mb-4 leading-relaxed">
        {t("forgot_admin_hint")}
      </div>

      <form action={formAction} className="flex flex-col gap-4">
        <div>
          <Label htmlFor="email" className="mb-1.5 text-[13px] font-semibold text-[#4a4d44]">
            {t("email")}
          </Label>
          <Input id="email" name="email" type="email" required autoComplete="email" className="h-auto py-3.5" />
        </div>

        {state.error && <div className="text-sm text-destructive">{state.error}</div>}

        <Button type="submit" disabled={pending} className="w-full h-auto py-3.5 text-[15px]">
          {pending ? "…" : t("send_reset")}
        </Button>
        <Button render={<Link href="/login" />} variant="ghost" className="w-full h-auto py-3">
          {t("back_login")}
        </Button>
      </form>
    </div>
  );
}
