import { PointsTabs } from "@/components/points/PointsTabs";
import { CustomersView } from "@/components/points/CustomersView";
import { CUSTOMERS_PAGE_SIZE, getCustomers } from "@/lib/data/points";

export const dynamic = "force-dynamic";

/** Points · Customers: everyone with billiards points, newest activity first. */
export default async function PointsCustomersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const search = (sp.q ?? "").trim().slice(0, 50);
  const page = Math.max(1, Math.floor(Number(sp.page) || 1));
  const result = await getCustomers(search, page);
  return (
    <div className="max-w-[960px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <PointsTabs />
      {result.ok ? (
        <CustomersView rows={result.data.rows} total={result.data.total} page={page} pageSize={CUSTOMERS_PAGE_SIZE} search={search} />
      ) : (
        <div className="bg-card border border-border rounded-[14px] p-5 text-[13px] text-destructive">{result.message}</div>
      )}
    </div>
  );
}
