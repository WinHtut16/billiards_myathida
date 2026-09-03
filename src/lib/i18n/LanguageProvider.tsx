"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { dictionary, type DictKey, type Lang } from "./dictionary";
import { setPreferredLang } from "@/app/actions/language";

interface LanguageContextValue {
  lang: Lang;
  t: (key: DictKey) => string;
  toggleLang: () => void;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

// Shared cookie name across all three admin apps (hub, this, MyaThida_Game) —
// switching language in one is meant to switch it everywhere. See DESIGN.md.
const STORAGE_KEY = "lang";

function persist(lang: Lang) {
  window.localStorage.setItem(STORAGE_KEY, lang);
  document.cookie = `${STORAGE_KEY}=${lang}; path=/; max-age=31536000; samesite=lax`;
}

export function LanguageProvider({
  initialLang,
  children,
}: {
  initialLang: Lang;
  children: ReactNode;
}) {
  // Start from the server-rendered value to keep hydration consistent, then
  // reconcile with localStorage (which the server can't see) after mount.
  const [lang, setLang] = useState<Lang>(initialLang);

  useEffect(() => {
    // One-time sync from localStorage (an external system the server can't
    // read), matching the server-rendered cookie value the rest of the time.
    const stored = window.localStorage.getItem(STORAGE_KEY) as Lang | null;
    if (stored && stored !== lang) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLang(stored);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      t: (key: DictKey) => dictionary[lang][key] ?? String(key),
      toggleLang: () => {
        const next: Lang = lang === "en" ? "my" : "en";
        setLang(next);
        persist(next);
        // Fire-and-forget through a server action. Calling Supabase from the
        // browser is refused on several Myanmar networks, so this used to be a
        // silent no-op for exactly the users it was meant to serve.
        void setPreferredLang(next);
      },
    }),
    [lang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLang() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLang must be used within a LanguageProvider");
  return ctx;
}
