import { StockHistoryPage } from "@/components/reports/StockHistoryPage";
import { getStockHistory } from "@/lib/data/stock";
import { getMenuForManagement } from "@/lib/data/menu";
import { getAdminNameMap } from "@/lib/data/admins";
import type { StockReason } from "@/lib/types/database";

const REASONS: StockReason[] = ["sale", "restock", "adjustment", "void_return"];

export default async function StockHistory({
  searchParams,
}: {
  searchParams: Promise<{ item?: string; reason?: string; page?: string }>;
}) {
  const { item, reason: rawReason, page: rawPage } = await searchParams;
  const reason = REASONS.includes(rawReason as StockReason) ? (rawReason as StockReason) : undefined;
  const page = rawPage ? Number(rawPage) : 1;

  const [{ movements, page: currentPage, pageCount }, { items }, adminNames] = await Promise.all([
    getStockHistory({ menuItemId: item, reason, page }),
    getMenuForManagement(),
    getAdminNameMap(),
  ]);

  return (
    <StockHistoryPage
      movements={movements}
      items={items}
      adminNames={adminNames}
      page={currentPage}
      pageCount={pageCount}
      menuItemId={item}
      reason={reason}
    />
  );
}
