import { MenuPage } from "@/components/menu/MenuPage";
import { getMenuForManagement } from "@/lib/data/menu";
import { isSuperadmin } from "@/lib/auth/guards";

export default async function Menu() {
  const [{ categories, items }, superadmin] = await Promise.all([getMenuForManagement(), isSuperadmin()]);
  return <MenuPage categories={categories} items={items} isSuperadmin={superadmin} />;
}
