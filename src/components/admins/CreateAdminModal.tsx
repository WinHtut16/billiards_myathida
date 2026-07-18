"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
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

interface State {
  error?: string;
  savedAt?: number;
}

export function CreateAdminModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useLang();
  const router = useRouter();
  const [state, formAction, pending] = useActionState<State, FormData>(async (_prev, formData) => {
    const result = await createAdmin(formData);
    return result.error ? { error: result.error } : { savedAt: Date.now() };
  }, {});

  const lastHandled = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (state.savedAt && state.savedAt !== lastHandled.current) {
      lastHandled.current = state.savedAt;
      toast.success(t("toast_admin"));
      onOpenChange(false);
      router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.savedAt]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>{t("adm_create_title")}</DialogTitle>
        </DialogHeader>
        <form action={formAction} className="flex flex-col gap-3.5">
          <div>
            <Label htmlFor="name_en" className="mb-1.5 text-[12.5px] font-semibold text-[#4a4d44]">
              {t("name")}
            </Label>
            <Input id="name_en" name="name_en" required />
          </div>
          <div>
            <Label htmlFor="email" className="mb-1.5 text-[12.5px] font-semibold text-[#4a4d44]">
              {t("email")}
            </Label>
            <Input id="email" name="email" type="email" required />
          </div>

          <div className="mt-1 p-2.5 px-3.5 bg-secondary rounded-[10px] text-xs text-[#5a6b60] leading-relaxed">
            {t("adm_invite_hint")}
          </div>

          {state.error && <div className="text-sm text-destructive">{state.error}</div>}

          <Button type="submit" disabled={pending} className="w-full h-auto py-3 mt-1">
            {t("adm_create")}
          </Button>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} className="w-full h-auto py-2.5 text-muted-foreground">
            {t("cancel")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
