"use client";

import { useState } from "react";
import { Download, Check } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { useInstallPrompt } from "@/lib/pwa/useInstallPrompt";
import { InstallInstructionsDialog } from "@/components/pwa/InstallInstructionsDialog";
import { Button } from "@/components/ui/button";

/** Permanent "Install app" entry on the Account page — findable even after
 * the InstallBanner has been dismissed. Always renders a button when not
 * yet installed: `beforeinstallprompt` only sometimes fires by the time this
 * mounts (browser heuristics, timing, a prior dismissal this session), so
 * gating visibility on `canPrompt` — as an earlier version of this
 * component did for non-iOS/macOS platforms — made the row silently vanish
 * on Windows/Android whenever that event hadn't landed yet. The fallback
 * "How to Install" always has somewhere to send the user, via
 * InstallInstructionsDialog's platform-specific (including generic
 * Chrome/Edge) instructions. */
export function InstallAppRow() {
  const { t } = useLang();
  const { platform, isStandalone, canPrompt, promptInstall } = useInstallPrompt();
  const [showInstructions, setShowInstructions] = useState(false);

  async function handleAction() {
    if (canPrompt) {
      await promptInstall();
    } else {
      setShowInstructions(true);
    }
  }

  return (
    <div className="bg-card border border-border rounded-[14px] p-5 flex items-center gap-3.5">
      <span className="w-10 h-10 rounded-full bg-secondary text-primary flex items-center justify-center flex-none">
        {isStandalone ? <Check size={19} /> : <Download size={19} />}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-[14.5px] font-semibold">{t("pwa_install")}</div>
        {isStandalone && <div className="text-[12.5px] text-muted-foreground mt-0.5">{t("pwa_installed")}</div>}
      </div>
      {!isStandalone && (
        <Button type="button" variant="secondary" onClick={handleAction} className="flex-none">
          {canPrompt ? t("pwa_install") : t("pwa_how")}
        </Button>
      )}
      <InstallInstructionsDialog open={showInstructions} onOpenChange={setShowInstructions} platform={platform} />
    </div>
  );
}
