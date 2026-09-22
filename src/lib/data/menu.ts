import { createClient } from "@/lib/supabase/server";
import type { MenuCategory, MenuItem } from "@/lib/types/database";

/** Active items only — used by the live-session order picker, which must never offer a discontinued item. */
export async function getMenu(): Promise<{ categories: MenuCategory[]; items: MenuItem[] }> {
  const supabase = await createClient();
  const [{ data: categories }, { data: items }] = await Promise.all([
    supabase.from("menu_categories").select("*").order("display_order"),
    supabase.from("menu_items").select("*").eq("is_active", true).order("name_en"),
  ]);
  return { categories: categories ?? [], items: items ?? [] };
}

/**
 * Every item, active or not — the /menu management screen needs disabled
 * items visible so staff can re-enable one; MenuPage filters client-side by
 * its "show disabled" toggle.
 */
export async function getMenuForManagement(): Promise<{ categories: MenuCategory[]; items: MenuItem[] }> {
  const supabase = await createClient();
  const [{ data: categories }, { data: items }] = await Promise.all([
    supabase.from("menu_categories").select("*").order("display_order"),
    supabase.from("menu_items").select("*").order("name_en"),
  ]);
  return { categories: categories ?? [], items: items ?? [] };
}
