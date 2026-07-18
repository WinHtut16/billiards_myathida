import type { Lang } from "@/lib/i18n/dictionary";

export function formatMoney(n: number, lang: Lang): string {
  return `${Math.round(n || 0).toLocaleString("en-US")} ${lang === "en" ? "Ks" : "ကျပ်"}`;
}

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h > 0 ? h + ":" : ""}${pad(m)}:${pad(ss)}`;
}
