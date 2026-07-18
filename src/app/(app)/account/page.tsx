import { redirect } from "next/navigation";
import { AccountPage } from "@/components/account/AccountPage";
import { getCurrentAdmin } from "@/lib/data/admin";

export default async function Account() {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/login");
  return <AccountPage admin={admin} />;
}
