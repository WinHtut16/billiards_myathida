"use client";

import { useEffect, useState } from "react";
import { pendingPointsCount } from "@/app/actions/points";

const POLL_MS = 30_000;

/**
 * Pending reward requests, for the Points nav badge. Polled through a server
 * action (nothing in the browser talks to Supabase), every 30 s while the tab
 * is visible and once on return. null = unknown, shown as no badge.
 */
export function usePendingPoints(): number | null {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      pendingPointsCount()
        .then((n) => {
          if (!cancelled) setCount(n);
        })
        .catch(() => {});
    };
    load();
    const timer = setInterval(load, POLL_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      cancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, []);

  return count;
}
