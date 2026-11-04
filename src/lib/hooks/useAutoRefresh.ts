"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const DEFAULT_INTERVAL_MS = 10_000;

/**
 * Periodically re-runs the current route's server components.
 *
 * This replaces a Supabase Realtime subscription. Realtime is a WebSocket to
 * *.supabase.co, and several Myanmar mobile operators refuse that connection
 * outright -- measured 2026-08-25: "connection refused" in 58-83ms on Ooredoo
 * WiFi, and silently dropped until a 12s timeout on Ooredoo mobile data, while
 * the same handset reached everything else normally. For those users the old
 * hook never delivered a single event, and nothing else refreshed the page: on
 * a POS that means staff staring at stale table occupancy.
 *
 * Polling keeps this on the app's own origin, which every network we tested
 * reaches. Everything else in this app is already server-rendered, so there is
 * no other browser -> Supabase traffic left to block.
 *
 * router.refresh() re-fetches server components while preserving client state,
 * so open dialogs, form input and scroll position survive a tick.
 *
 * The per-table `watches` argument the Realtime version took is gone: it only
 * ever decided *when* to refresh, and a timer does not need to know which table
 * changed.
 */
export function useAutoRefresh(intervalMs: number = DEFAULT_INTERVAL_MS) {
  const router = useRouter();

  useEffect(() => {
    let lastRefresh = 0;
    // Bringing a tab back into focus fires both "visibilitychange" and
    // "focus" -- without this guard, every return-to-tab cost two full
    // round trips (layout + page) back to back instead of one.
    const MIN_GAP_MS = 1000;

    const refresh = () => {
      // A POS screen sits open for hours. Refreshing a tab nobody is looking at
      // spends the venue's bandwidth for nothing; the listener below catches up
      // the moment it is brought back.
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastRefresh < MIN_GAP_MS) return;
      lastRefresh = now;
      router.refresh();
    };

    const timer = setInterval(refresh, intervalMs);
    const onVisibilityChange = () => refresh();

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("focus", refresh);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("focus", refresh);
    };
  }, [router, intervalMs]);
}
