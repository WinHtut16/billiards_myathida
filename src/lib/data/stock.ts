import { createClient } from "@/lib/supabase/server";
import type { StockMovement, StockReason } from "@/lib/types/database";

/**
 * Full stock-movement browser, backing /menu/stock-history — mirrors
 * MyaThida_Game's getStockHistory (src/lib/data/catalogue.ts:263-320): one
 * page at a time, narrowed by item/reason/date range, with an exact total
 * for the pager. Filtering and paging happen in Postgres because this list
 * is unbounded.
 */
export const STOCK_HISTORY_PAGE_SIZE = 50;

export interface StockHistoryFilters {
  menuItemId?: string;
  reason?: StockReason;
  from?: string; // YYYY-MM-DD, inclusive (local Yangon day)
  to?: string; // YYYY-MM-DD, inclusive (local Yangon day)
  page?: number; // 1-based
}

export interface StockHistoryRow extends StockMovement {
  menu_items: { name_en: string; name_my: string } | null;
}

export interface StockHistoryData {
  movements: StockHistoryRow[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
}

/** Local calendar day (Yangon, UTC+6:30) -> UTC instant, for the `from`/`to` filters. */
function yangonDayStart(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  const yangonMidnightMs = Date.UTC(y, m - 1, d);
  return new Date(yangonMidnightMs - (6 * 60 + 30) * 60000);
}

export async function getStockHistory(filters: StockHistoryFilters): Promise<StockHistoryData> {
  const supabase = await createClient();
  const pageSize = STOCK_HISTORY_PAGE_SIZE;
  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const offset = (page - 1) * pageSize;

  let query = supabase
    .from("stock_movements")
    .select("*, menu_items(name_en, name_my)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + pageSize - 1);

  const fromInstant = filters.from ? yangonDayStart(filters.from) : null;
  const toInstant = filters.to ? yangonDayStart(filters.to) : null;
  if (fromInstant) query = query.gte("created_at", fromInstant.toISOString());
  if (toInstant) query = query.lt("created_at", new Date(toInstant.getTime() + 86_400_000).toISOString());
  if (filters.menuItemId) query = query.eq("menu_item_id", filters.menuItemId);
  if (filters.reason) query = query.eq("reason", filters.reason);

  const { data, error, count } = await query;
  if (error) {
    console.error("[billiards] getStockHistory failed:", error.code, error.message);
    return { movements: [], total: 0, page, pageCount: 1, pageSize };
  }

  const movements = (data ?? []) as unknown as StockHistoryRow[];
  const total = count ?? movements.length;

  return {
    movements,
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    pageSize,
  };
}
