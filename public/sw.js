// Minimal passthrough service worker.
//
// Its only job is to exist and register — Chromium requires an active SW
// with a fetch handler before it will fire `beforeinstallprompt`. It
// deliberately does NOT cache anything: no `respondWith`, no cache storage.
// Every request still goes straight to the network, so a fresh deploy is
// visible on the very next page load — no stale app shell, no manual
// "new version available, refresh" step. Do not add caching here without
// also adding update-detection UI, or installs will start showing old builds.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // No-op: let the browser handle the request normally.
});
