"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { PaymentMethod } from "@/lib/types/database";

export interface ActionResult {
  error?: string;
}

export async function startSession(tableId: string): Promise<ActionResult & { sessionId?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const { data, error } = await supabase
    .from("sessions")
    .insert({ table_id: tableId, opened_by: user.id })
    .select("id")
    .single();

  if (error) {
    // Unique violation means another device already started this table.
    return { error: "This table already has an active session." };
  }

  revalidatePath("/dashboard");
  return { sessionId: data.id };
}

export async function addOrderItem(sessionId: string, menuItemId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_order_item", {
    p_session_id: sessionId,
    p_menu_item_id: menuItemId,
    p_qty: 1,
  });
  if (error) return { error: error.message };

  revalidatePath(`/session/${sessionId}`);
  return {};
}

export async function removeOrderItem(sessionId: string, menuItemId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_order_item", {
    p_session_id: sessionId,
    p_menu_item_id: menuItemId,
    p_qty: 1,
  });
  if (error) return { error: error.message };

  revalidatePath(`/session/${sessionId}`);
  return {};
}

export async function checkoutSession(
  sessionId: string,
  paymentMethod: PaymentMethod,
  waiveBlocks = 0
): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("checkout_session", {
    p_session_id: sessionId,
    p_payment_method: paymentMethod,
    p_waive_blocks: waiveBlocks,
  });
  if (error) return { error: error.message };

  revalidatePath("/dashboard");
  revalidatePath("/reports");
  return {};
}
