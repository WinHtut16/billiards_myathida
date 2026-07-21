"use client";

import { useState, useSyncExternalStore } from "react";
import { Download, X } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { useInstallPrompt } from "@/lib/pwa/useInstallPrompt";
import { InstallInstructionsDialog } from "@/components/pwa/InstallInstructionsDialog";
import { cn } from "@/lib/utils";

const DISMISS_KEY = "mt-pwa-install-dismissed";
const DISMISS_EVENT = "mt-pwa-dismiss-changed";

function getDismissedSnapshot() {
  return localStorage.getItem(DISMISS_KEY) === "1";
}
function getDismissedServerSnapshot() {
  return true; // hidden by default until the client confirms the real value
}
function subscribeDismissed(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(DISMISS_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(DISMISS_EVENT, callback);
  };
}

/**
 * One-time dismissible banner offering to install the app. Hidden entirely
 * once installed (standalone), once dismissed (remembered in localStorage),
 * or on a platform with no known install path (e.g. desktop Firefox).
 */
export function InstallBanner({ offsetForBottomNav = false }: { offsetForBottomNav?: boolean }) {
  const { t } = useLang();
  const { platform, isStandalone, canPrompt, promptInstall } = useInstallPrompt();
  const dismissed = useSyncExternalStore(subscribeDismissed, getDismissedSnapshot, getDismissedServerSnapshot);
  const [showInstructions, setShowInstructions] = useState(false);

  const instructionsOnly = !canPrompt && (platform === "ios" || platform === "macos");
  const eligible = canPrompt || instructionsOnly;

  if (isStandalone || dismissed || !eligible) return null;

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, "1");
    window.dispatchEvent(new Event(DISMISS_EVENT));
  }

  async function handleAction() {
    if (canPrompt) {
      await promptInstall();
    } else {
      setShowInstructions(true);
    }
  }

  return (
    <>
      <div
        className={cn(
          "fixed left-3 right-3 z-30 max-w-[420px] mx-auto bg-card border border-border rounded-[14px] shadow-lg p-3 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-300",
          offsetForBottomNav ? "bottom-[78px] md:bottom-3" : "bottom-3"
        )}
      >
        <span className="w-9 h-9 rounded-full bg-secondary text-primary flex items-center justify-center flex-none">
          <Download size={18} />
        </span>
        <div className="flex-1 min-w-0 text-[12.5px] text-muted-foreground leading-snug">{t("pwa_banner_text")}</div>
        <button
          type="button"
          onClick={handleAction}
          className="flex-none bg-primary text-primary-foreground rounded-[9px] px-3 py-2 text-[12.5px] font-semibold cursor-pointer"
        >
          {canPrompt ? t("pwa_install") : t("pwa_how")}
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("pwa_dismiss")}
          className="flex-none text-muted-foreground p-1 cursor-pointer bg-transparent border-none"
        >
          <X size={16} />
        </button>
      </div>
      <InstallInstructionsDialog open={showInstructions} onOpenChange={setShowInstructions} platform={platform} />
    </>
  );
}
