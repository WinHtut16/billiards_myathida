"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireActiveAdmin, requireSuperadmin } from "@/lib/auth/guards";

export interface ActionResult {
  error?: string;
}

export async function createMenuItem(formData: FormData): Promise<ActionResult> {
  // Creating an item is catalogue work, same rank as editing one. Without
  // this the only thing stopping a plain admin is the RLS policy, and what
  // the user would see is Postgres' "new row violates row-level security
  // policy" rather than a sentence.
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  const categoryId = String(formData.get("category_id") ?? "");
  const nameEn = String(formData.get("name_en") ?? "").trim();
  const nameMy = String(formData.get("name_my") ?? "").trim() || nameEn;
  const price = Number(formData.get("price") ?? 0);
  const stock = Number(formData.get("stock") ?? 0);

  if (!categoryId || !nameEn || !Number.isFinite(price) || price < 0) {
    return { error: "Name, category and a valid price are required." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("menu_items").insert({
    category_id: categoryId,
    name_en: nameEn,
    name_my: nameMy,
    price,
    stock_qty: Number.isFinite(stock) && stock > 0 ? stock : 0,
  });

  if (error) return { error: error.message };
  revalidatePath("/menu");
  return {};
}

/** Full item edit (name/price/category/stock) — superadmin only, like every other catalogue write including adjustStock/restockItem. */
export async function updateMenuItem(formData: FormData): Promise<ActionResult> {
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  const id = String(formData.get("id") ?? "");
  const categoryId = String(formData.get("category_id") ?? "");
  const nameEn = String(formData.get("name_en") ?? "").trim();
  const nameMy = String(formData.get("name_my") ?? "").trim() || nameEn;
  const price = Number(formData.get("price") ?? 0);
  const stock = Number(formData.get("stock") ?? 0);

  if (!id || !categoryId || !nameEn || !Number.isFinite(price) || price < 0) {
    return { error: "Name, category and a valid price are required." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("menu_items")
    .update({
      category_id: categoryId,
      name_en: nameEn,
      name_my: nameMy,
      price,
      stock_qty: Number.isFinite(stock) && stock >= 0 ? stock : 0,
    })
    .eq("id", id);

  if (error) return { error: error.message };
  revalidatePath("/menu");
  return {};
}

/**
 * Enable/disable a menu item — any active admin, matching game.set_product_active.
 * Goes through billiards.set_menu_item_active(), a narrow RPC that only ever
 * touches `is_active`, because RLS cannot restrict by column and the
 * menu_items UPDATE policy (superadmin-only) also guards price/name.
 * Disabling hides an item from the menu (getMenu filters is_active=true)
 * without touching past orders/reports; it must always be pairable with
 * re-enabling, or a plain admin could make an item unrecoverable.
 */
export async function setMenuItemActive(menuItemId: string, active: boolean): Promise<ActionResult> {
  const guard = await requireActiveAdmin();
  if (guard.error) return guard;

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_menu_item_active", {
    p_menu_item_id: menuItemId,
    p_active: active,
  });
  if (error) return { error: error.message };

  revalidatePath("/menu");
  return {};
}

/** Thin wrapper kept for existing callers: disabling is what "delete" has always meant here (see setMenuItemActive). */
export async function deleteMenuItem(menuItemId: string): Promise<ActionResult> {
  return setMenuItemActive(menuItemId, false);
}

/**
 * Any active admin, matching game.set_stock. Ordinary sales are untouched:
 * taking an order goes through add_order_item, which moves stock itself and
 * is already open to any admin on shift.
 *
 * adjust_stock() checks is_active_admin() too. This guard is here so the
 * refusal is a sentence rather than the raw "not authorized" the RPC raises.
 */
export async function adjustStock(
  menuItemId: string,
  delta: number,
  reason: "restock" | "adjustment" = "adjustment"
): Promise<ActionResult> {
  const guard = await requireActiveAdmin();
  if (guard.error) return guard;

  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock", {
    p_menu_item_id: menuItemId,
    p_delta: delta,
    p_reason: reason,
  });
  if (error) return { error: error.message };
  revalidatePath("/menu");
  return {};
}

export async function restockItem(menuItemId: string): Promise<ActionResult> {
  return adjustStock(menuItemId, 10, "restock");
}
