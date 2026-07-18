"use client";

import { Languages } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

export function LangToggleButton({
  variant = "pill",
  className,
}: {
  variant?: "pill" | "block" | "compact";
  className?: string;
}) {
  const { t, lang, toggleLang } = useLang();

  if (variant === "compact") {
    return (
      <button
        onClick={toggleLang}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-2 text-[12.5px] font-semibold cursor-pointer",
          className
        )}
      >
        <Languages size={16} />
        <span>{lang.toUpperCase()}</span>
      </button>
    );
  }

  if (variant === "block") {
    return (
      <button
        onClick={toggleLang}
        className={cn(
          "flex items-center gap-2.5 rounded-[11px] border border-border bg-background px-3 py-2.5 text-[13.5px] font-semibold cursor-pointer w-full",
          className
        )}
      >
        <Languages size={17} />
        <span>{t("langOther")}</span>
      </button>
    );
  }

  return (
    <button
      onClick={toggleLang}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3.5 py-2 text-[13px] font-semibold cursor-pointer",
        className
      )}
    >
      <Languages size={17} />
      <span>{t("langOther")}</span>
    </button>
  );
}
