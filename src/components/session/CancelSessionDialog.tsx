"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { cancelActiveSession } from "@/app/actions/sessions";

/**
 * Cancel a running session, same as the game shop: a reason is required
 * (the button stays disabled until one is typed), nothing is charged, food
 * goes back to stock, and "Keep it open" backs out.
 */
export function CancelSessionDialog({
  open,
  onOpenChange,
  sessionId,
  tableName,
  onCancelled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  tableName: string;
  onCancelled: () => void;
}) {
  const { t } = useLang();
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await cancelActiveSession(sessionId, reason);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success(t("toast_cancelled"));
      onOpenChange(false);
      onCancelled();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>{t("sess_cancel_title")}</DialogTitle>
          <DialogDescription>{tableName}</DialogDescription>
        </DialogHeader>
        <p className="text-[12.5px] text-muted-foreground leading-relaxed">{t("sess_cancel_hint")}</p>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t("sess_cancel_reason")}
          autoFocus
          className="w-full rounded-lg border border-border bg-card p-2.5 text-[13.5px] outline-none"
        />
        <div className="flex gap-2">
          <Button
            variant="destructive"
            onClick={confirm}
            loading={pending}
            disabled={reason.trim() === ""}
            className="flex-1 h-auto py-3"
          >
            {t("sess_cancel_confirm")}
          </Button>
          <Button variant="outline" disabled={pending} onClick={() => onOpenChange(false)} className="h-auto py-3">
            {t("sess_keep_open")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
