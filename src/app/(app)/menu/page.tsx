import { MenuPage } from "@/components/menu/MenuPage";
import { getMenu } from "@/lib/data/menu";

export default async function Menu() {
  const { categories, items } = await getMenu();
  return <MenuPage categories={categories} items={items} />;
}
