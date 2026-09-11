import { MenuPage } from "@/components/menu/MenuPage";
import { getMenu } from "@/lib/data/menu";
import { isSuperadmin } from "@/lib/auth/guards";

export default async function Menu() {
  const [{ categories, items }, superadmin] = await Promise.all([getMenu(), isSuperadmin()]);
  return <MenuPage categories={categories} items={items} isSuperadmin={superadmin} />;
}
