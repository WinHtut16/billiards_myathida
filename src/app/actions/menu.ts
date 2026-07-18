"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface ActionResult {
  error?: string;
}

export async function createMenuItem(formData: FormData): Promise<ActionResult> {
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

export async function adjustStock(
  menuItemId: string,
  delta: number,
  reason: "restock" | "adjustment" = "adjustment"
): Promise<ActionResult> {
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
