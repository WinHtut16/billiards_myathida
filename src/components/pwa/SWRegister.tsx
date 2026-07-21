"use client";

import { useEffect } from "react";

/** Registers the passthrough service worker (see public/sw.js) — required for
 * Chromium to consider the app installable. Mounted once in the root layout. */
export function SWRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Best-effort: install UI simply won't offer the native prompt if this fails.
      });
    }
  }, []);

  return null;
}
