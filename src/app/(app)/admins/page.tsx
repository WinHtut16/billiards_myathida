import { AdminsPage } from "@/components/admins/AdminsPage";
import { getAdmins } from "@/lib/data/admins";

export default async function Admins() {
  const admins = await getAdmins();
  return <AdminsPage admins={admins} />;
}
