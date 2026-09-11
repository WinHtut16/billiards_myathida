import { redirect } from "next/navigation";
import { ManageHistoryPage } from "@/components/reports/ManageHistoryPage";
import { isSuperadmin } from "@/lib/auth/guards";

export default async function ManageHistory() {
  if (!(await isSuperadmin())) redirect("/reports");
  return <ManageHistoryPage />;
}
