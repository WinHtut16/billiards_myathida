import { createClient } from "@/lib/supabase/server";
import type { MenuCategory, MenuItem } from "@/lib/types/database";

export async function getMenu(): Promise<{ categories: MenuCategory[]; items: MenuItem[] }> {
  const supabase = await createClient();
  const [{ data: categories }, { data: items }] = await Promise.all([
    supabase.from("menu_categories").select("*").order("display_order"),
    supabase.from("menu_items").select("*").eq("is_active", true).order("name_en"),
  ]);
  return { categories: categories ?? [], items: items ?? [] };
}
