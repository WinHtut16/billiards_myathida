import { redirect } from "next/navigation";
import { ManageHistoryPage } from "@/components/reports/ManageHistoryPage";
import { getCurrentAdmin } from "@/lib/data/admin";

export default async function ManageHistory() {
  const me = await getCurrentAdmin();
  if (me?.role !== "superadmin") redirect("/reports");
  return <ManageHistoryPage />;
}
