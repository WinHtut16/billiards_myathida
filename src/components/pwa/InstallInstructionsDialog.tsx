"use client";

import { Share, MoreVertical, MonitorDown } from "lucide-react";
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

  const [title, steps, Icon] =
    platform === "ios"
      ? [t("pwa_ios_title"), t("pwa_ios_steps"), Share]
      : platform === "macos"
        ? [t("pwa_mac_title"), t("pwa_mac_steps"), MoreVertical]
        : [t("pwa_other_title"), t("pwa_other_steps"), MonitorDown];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{steps}</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-center gap-2 py-4 text-muted-foreground">
          <Icon size={28} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
