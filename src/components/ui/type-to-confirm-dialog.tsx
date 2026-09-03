"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLang } from "@/lib/i18n/LanguageProvider";

/**
 * Like ConfirmDialog, but for actions severe enough that a single click-through
 * isn't enough friction (e.g. permanent bulk data deletion) — the confirm
 * button stays disabled until the exact word is typed. The word itself is
 * kept in English regardless of app language, matching the common
 * type-DELETE-to-confirm convention.
 */
export function TypeToConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmWord,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmWord: string;
  confirmLabel: string;
  onConfirm: () => Promise<{ error?: string } | void>;
}) {
  const { t } = useLang();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const [typed, setTyped] = useState("");

  function handleOpenChange(next: boolean) {
    if (!next) {
      setError(undefined);
      setTyped("");
    }
    onOpenChange(next);
  }

  async function handleConfirm() {
    setPending(true);
    const result = await onConfirm();
    setPending(false);
    if (result?.error) {
      setError(result.error);
      return;
    }
    handleOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div>
          <Label htmlFor="type_confirm" className="mb-1.5 text-[12.5px] font-semibold text-foreground">
            {t("type_confirm_hint").replace("{word}", confirmWord)}
          </Label>
          <Input
            id="type_confirm"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder={confirmWord}
            className="font-mono"
            autoComplete="off"
          />
        </div>

        {error && <div className="text-sm text-destructive">{error}</div>}

        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="destructive"
            loading={pending}
            disabled={typed !== confirmWord}
            onClick={handleConfirm}
            className="w-full h-auto py-3"
          >
            {confirmLabel}
          </Button>
          <Button
            type="button"
            variant="ghost"
            disabled={pending}
            onClick={() => handleOpenChange(false)}
            className="w-full h-auto py-2.5 text-muted-foreground"
          >
            {t("cancel")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
