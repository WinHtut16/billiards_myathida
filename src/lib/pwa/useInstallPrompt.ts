"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export type InstallPlatform = "android" | "ios" | "macos" | "windows" | "other";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function detectPlatform(): InstallPlatform {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return "ios";
  // iPadOS 13+ reports as "Macintosh" but exposes touch points — check before macos.
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return "ios";
  if (/Macintosh/.test(ua)) return "macos";
  if (/Android/.test(ua)) return "android";
  if (/Windows/.test(ua)) return "windows";
  return "other";
}

function platformServerSnapshot(): InstallPlatform {
  return "other";
}

function noopSubscribe() {
  return () => {};
}

function isStandaloneSnapshot(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
}

function isStandaloneServerSnapshot(): boolean {
  return false;
}

function subscribeStandalone(callback: () => void) {
  const mql = window.matchMedia("(display-mode: standalone)");
  mql.addEventListener("change", callback);
  window.addEventListener("appinstalled", callback);
  return () => {
    mql.removeEventListener("change", callback);
    window.removeEventListener("appinstalled", callback);
  };
}

/**
 * Cross-platform "install this app" state. Android/desktop-Chromium fire
 * `beforeinstallprompt`, which we capture and can trigger programmatically
 * (`promptInstall`). iOS and macOS Safari never fire that event — Apple
 * requires the manual Share/File-menu steps — so callers should show
 * instructions instead of a button when `canPrompt` is false there.
 *
 * platform/isStandalone read via useSyncExternalStore (not a plain
 * effect+setState) — this is genuinely external browser state, and
 * useSyncExternalStore is the primitive that avoids the server/client
 * snapshot mismatch without a synchronous setState-in-effect.
 */
export function useInstallPrompt() {
  const platform = useSyncExternalStore(noopSubscribe, detectPlatform, platformServerSnapshot);
  const isStandalone = useSyncExternalStore(subscribeStandalone, isStandaloneSnapshot, isStandaloneServerSnapshot);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    function onBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    }
    function onInstalled() {
      setDeferred(null);
    }

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
  }, [deferred]);

  return {
    platform,
    isStandalone,
    canPrompt: deferred !== null,
    promptInstall,
  };
}
