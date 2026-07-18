import { AdminsPage } from "@/components/admins/AdminsPage";
import { getAdmins } from "@/lib/data/admins";
import { getCurrentAdmin } from "@/lib/data/admin";

export default async function Admins() {
  const [admins, me] = await Promise.all([getAdmins(), getCurrentAdmin()]);
  return <AdminsPage admins={admins} currentAdminId={me?.id ?? ""} />;
}
