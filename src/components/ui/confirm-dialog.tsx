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
import { useLang } from "@/lib/i18n/LanguageProvider";

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<{ error?: string } | void>;
}) {
  const { t } = useLang();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  function handleOpenChange(next: boolean) {
    if (!next) setError(undefined);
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
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {error && <div className="text-sm text-destructive">{error}</div>}

        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="destructive"
            disabled={pending}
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
