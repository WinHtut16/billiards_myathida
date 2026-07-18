import { MenuPage } from "@/components/menu/MenuPage";
import { getMenu } from "@/lib/data/menu";
import { getCurrentAdmin } from "@/lib/data/admin";

export default async function Menu() {
  const [{ categories, items }, me] = await Promise.all([getMenu(), getCurrentAdmin()]);
  return <MenuPage categories={categories} items={items} isSuperadmin={me?.role === "superadmin"} />;
}
