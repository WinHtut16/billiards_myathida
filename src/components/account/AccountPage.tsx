"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { updateOwnProfile } from "@/app/actions/admins";
import { changeOwnPassword } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { InstallAppRow } from "@/components/pwa/InstallAppRow";
import type { Admin } from "@/lib/types/database";

interface FormState {
  error?: string;
  savedAt?: number;
}

export function AccountPage({ admin }: { admin: Admin }) {
  const { t } = useLang();

  const [profileState, profileAction, profilePending] = useActionState<FormState, FormData>(
    async (_prev, formData) => {
      const result = await updateOwnProfile(formData);
      return result.error ? { error: result.error } : { savedAt: Date.now() };
    },
    {}
  );
  const lastProfileSaved = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (profileState.savedAt && profileState.savedAt !== lastProfileSaved.current) {
      lastProfileSaved.current = profileState.savedAt;
      toast.success(t("toast_saved"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileState.savedAt]);

  const passwordFormRef = useRef<HTMLFormElement>(null);
  const [passwordState, passwordAction, passwordPending] = useActionState<FormState, FormData>(
    async (_prev, formData) => {
      const result = await changeOwnPassword(formData);
      return result.error ? { error: result.error } : { savedAt: Date.now() };
    },
    {}
  );
  const lastPasswordSaved = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (passwordState.savedAt && passwordState.savedAt !== lastPasswordSaved.current) {
      lastPasswordSaved.current = passwordState.savedAt;
      toast.success(t("toast_saved"));
      passwordFormRef.current?.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passwordState.savedAt]);

  return (
    <div className="max-w-[520px] mx-auto flex flex-col gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300">

      <form action={profileAction} className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-4">
        <div className="text-[15px] font-bold">{t("myaccount_profile")}</div>
        <div>
          <Label htmlFor="full_name" className="mb-1.5 text-[13px] font-semibold text-foreground">
            {t("name")}
          </Label>
          <Input id="full_name" name="full_name" defaultValue={admin.full_name} required />
        </div>
        {admin.role === "admin" && (
          <div>
            <Label htmlFor="phone" className="mb-1.5 text-[13px] font-semibold text-foreground">
              {t("phone")}
            </Label>
            <Input id="phone" name="phone" type="tel" defaultValue={admin.phone ?? ""} placeholder={t("phone_ph")} required />
          </div>
        )}

        {profileState.error && <div className="text-sm text-destructive">{profileState.error}</div>}

        <Button type="submit" loading={profilePending} className="self-start h-auto py-3 px-6">
          <Check size={18} />
          {t("set_save")}
        </Button>
      </form>

      <form
        ref={passwordFormRef}
        action={passwordAction}
        className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-4"
      >
        <div className="text-[15px] font-bold">{t("myaccount_password")}</div>
        <div>
          <Label htmlFor="account_password" className="mb-1.5 text-[13px] font-semibold text-foreground">
            {t("new_password")}
          </Label>
          <PasswordInput id="account_password" name="password" required minLength={8} autoComplete="new-password" />
        </div>
        <div>
          <Label htmlFor="account_confirm" className="mb-1.5 text-[13px] font-semibold text-foreground">
            {t("confirm_password")}
          </Label>
          <PasswordInput id="account_confirm" name="confirm" required minLength={8} autoComplete="new-password" />
        </div>

        {passwordState.error && <div className="text-sm text-destructive">{passwordState.error}</div>}

        <Button type="submit" loading={passwordPending} className="self-start h-auto py-3 px-6">
          <Check size={18} />
          {t("save_password")}
        </Button>
      </form>

      <InstallAppRow />
    </div>
  );
}
