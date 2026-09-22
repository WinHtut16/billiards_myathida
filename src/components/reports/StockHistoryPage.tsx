"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, History } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { EmptyState } from "@/components/ui/empty-state";
import type { StockHistoryRow } from "@/lib/data/stock";
import type { MenuItem, StockReason } from "@/lib/types/database";
import type { DictKey } from "@/lib/i18n/dictionary";

const REASON_LABEL_KEY: Record<StockReason, DictKey> = {
  sale: "sh_reason_sale",
  restock: "sh_reason_restock",
  adjustment: "sh_reason_adjustment",
  void_return: "sh_reason_void_return",
};

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function StockHistoryPage({
  movements,
  items,
  adminNames,
  page,
  pageCount,
  menuItemId,
  reason,
}: {
  movements: StockHistoryRow[];
  items: MenuItem[];
  adminNames: Record<string, string>;
  page: number;
  pageCount: number;
  menuItemId?: string;
  reason?: StockReason;
}) {
  const { t, lang } = useLang();
  const router = useRouter();

  function pushFilters(next: { menuItemId?: string; reason?: StockReason; page?: number }) {
    const params = new URLSearchParams();
    const item = next.menuItemId !== undefined ? next.menuItemId : menuItemId;
    const r = next.reason !== undefined ? next.reason : reason;
    const p = next.page ?? 1;
    if (item) params.set("item", item);
    if (r) params.set("reason", r);
    if (p > 1) params.set("page", String(p));
    router.push(`/menu/stock-history${params.size ? `?${params}` : ""}`);
  }

  return (
    <div className="max-w-[900px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex items-center gap-2.5 mb-4.5">
        <Link
          href="/menu"
          className="w-[38px] h-[38px] rounded-[10px] border border-border bg-card inline-flex items-center justify-center flex-none"
        >
          <ChevronLeft size={20} />
        </Link>
        <div className="text-[17px] font-bold flex-1">{t("stock_history")}</div>
      </div>

      <div className="flex flex-wrap gap-2.5 mb-3.5">
        <select
          value={menuItemId ?? ""}
          onChange={(e) => pushFilters({ menuItemId: e.target.value || undefined, page: 1 })}
          className="rounded-[10px] border border-border bg-card px-3 py-2 text-[13px]"
        >
          <option value="">{t("sh_item")}</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {lang === "en" ? i.name_en : i.name_my}
            </option>
          ))}
        </select>
        <select
          value={reason ?? ""}
          onChange={(e) => pushFilters({ reason: (e.target.value as StockReason) || undefined, page: 1 })}
          className="rounded-[10px] border border-border bg-card px-3 py-2 text-[13px]"
        >
          <option value="">{t("sh_reason")}</option>
          {(["sale", "restock", "adjustment", "void_return"] as StockReason[]).map((r) => (
            <option key={r} value={r}>
              {t(REASON_LABEL_KEY[r])}
            </option>
          ))}
        </select>
      </div>

      {movements.length === 0 && <EmptyState icon={History} message={t("sh_empty")} />}

      {movements.length > 0 && (
        <div className="bg-card border border-border rounded-[14px] overflow-hidden">
          <div className="flex flex-col">
            {movements.map((m) => (
              <div key={m.id} className="flex items-center gap-3 p-3.5 px-4 border-b border-border last:border-b-0">
                <div className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-semibold">
                    {m.menu_items ? (lang === "en" ? m.menu_items.name_en : m.menu_items.name_my) : "—"}
                  </div>
                  <div className="text-[11.5px] text-muted-foreground">
                    {fmtDateTime(m.created_at)} · {m.created_by ? adminNames[m.created_by] ?? "—" : "—"}
                    {m.note ? ` · ${m.note}` : ""}
                  </div>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-muted text-muted-foreground flex-none">
                  {t(REASON_LABEL_KEY[m.reason])}
                </span>
                <span
                  className={`text-[13.5px] font-bold font-mono w-[56px] text-right flex-none ${
                    m.change > 0 ? "text-primary" : "text-destructive"
                  }`}
                >
                  {m.change > 0 ? `+${m.change}` : m.change}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between mt-3.5 text-[13px]">
          <button
            onClick={() => pushFilters({ page: page - 1 })}
            disabled={page <= 1}
            className="px-3 py-1.5 rounded-[9px] border border-border bg-card disabled:opacity-40"
          >
            {t("sh_prev")}
          </button>
          <span className="text-muted-foreground">{t("sh_page_of").replace("{page}", String(page)).replace("{total}", String(pageCount))}</span>
          <button
            onClick={() => pushFilters({ page: page + 1 })}
            disabled={page >= pageCount}
            className="px-3 py-1.5 rounded-[9px] border border-border bg-card disabled:opacity-40"
          >
            {t("sh_next")}
          </button>
        </div>
      )}
    </div>
  );
}
