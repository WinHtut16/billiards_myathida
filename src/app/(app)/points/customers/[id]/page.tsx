import { redirect } from "next/navigation";
import { PointsTabs } from "@/components/points/PointsTabs";
import { CustomerDetail } from "@/components/points/CustomerDetail";
import { getCustomer } from "@/lib/data/points";
import { cleanRouteParam } from "@/lib/route-param";

export const dynamic = "force-dynamic";

/** One customer's billiards balance, history and corrections. */
export default async function PointsCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const customer = await getCustomer(cleanRouteParam(id));
  if (!customer.ok) redirect("/points/customers");
  return (
    <div className="max-w-[960px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <PointsTabs />
      <CustomerDetail customer={customer.data} />
    </div>
  );
}
