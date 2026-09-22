"use client";

import { Share, MoreVertical } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useLang } from "@/lib/i18n/LanguageProvider";
import type { InstallPlatform } from "@/lib/pwa/useInstallPrompt";

export function InstallInstructionsDialog({
  open,
  onOpenChange,
  platform,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  platform: InstallPlatform;
}) {
  const { t } = useLang();
  const isIos = platform === "ios";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle>{isIos ? t("pwa_ios_title") : t("pwa_mac_title")}</DialogTitle>
          <DialogDescription>{isIos ? t("pwa_ios_steps") : t("pwa_mac_steps")}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-center gap-2 py-4 text-muted-foreground">
          {isIos ? <Share size={28} /> : <MoreVertical size={28} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
