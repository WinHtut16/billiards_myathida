"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/**
 * Writes for the Points section, through the hub's public.loyalty_*
 * functions. Each re-checks the caller in the database (billiards grant;
 * global superadmin for reward edits and clearing history), so a hidden
 * button is a courtesy, never the boundary. Their messages are written for
 * staff, so they pass through.
 */

const APP = "billiards" as const;

export interface ActionResult {
  error?: string;
}

function explain(where: string, error: { code?: string; message: string }): ActionResult {
  console.error(`[billiards] ${where} failed`, error.code, error.message);
  if (error.code === "PGRST202" || error.code === "42883") {
    return { error: "Points need the latest database update (loyalty-zone-admin-migration.sql in the hub). Ask the owner to run it." };
  }
  return { error: error.message };
}

function refresh() {
  revalidatePath("/points", "layout");
}

export async function saveReward(input: {
  id: string | null;
  name: string;
  nameMy: string;
  description: string;
  descriptionMy: string;
  pointsCost: number;
  stock: number | null;
}): Promise<ActionResult> {
  if (!input.name.trim()) return { error: "Name is required." };
  if (!Number.isInteger(input.pointsCost) || input.pointsCost < 1) {
    return { error: "Points cost must be a whole number of 1 or more." };
  }
  if (input.stock !== null && (!Number.isInteger(input.stock) || input.stock < 0)) {
    return { error: "Stock must be empty (unlimited) or 0 or more." };
  }
  const supabase = await createClient();
  const { error } = await supabase.schema("public").rpc("loyalty_save_reward", {
    p_app: APP,
    p_id: input.id,
    p_name: input.name,
    p_name_my: input.nameMy,
    p_description: input.description,
    p_description_my: input.descriptionMy,
    p_points_cost: input.pointsCost,
    p_stock: input.stock,
  });
  if (error) return explain("loyalty_save_reward", error);
  refresh();
  return {};
}

export async function setRewardActive(id: string, active: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .schema("public")
    .rpc("loyalty_set_reward_active", { p_app: APP, p_id: id, p_active: active });
  if (error) return explain("loyalty_set_reward_active", error);
  refresh();
  return {};
}

export async function deleteReward(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.schema("public").rpc("loyalty_delete_reward", { p_app: APP, p_id: id });
  if (error) return explain("loyalty_delete_reward", error);
  refresh();
  return {};
}

export async function resolveRequest(id: string, action: "approve" | "reject"): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase
    .schema("public")
    .rpc("loyalty_resolve_request", { p_app: APP, p_id: id, p_action: action, p_notes: null });
  if (error) return explain("loyalty_resolve_request", error);
  refresh();
  return {};
}

export async function clearHistory(ids: string[]): Promise<ActionResult> {
  if (ids.length === 0) return {};
  const supabase = await createClient();
  const { error } = await supabase.schema("public").rpc("loyalty_clear_history", { p_app: APP, p_ids: ids });
  if (error) return explain("loyalty_clear_history", error);
  refresh();
  return {};
}

/**
 * One REGISTERED customer by full phone number, with or without points here.
 * The database accepts an exact number only, so staff cannot browse people
 * who never came to this hall.
 */
export async function findCustomer(
  phone: string
): Promise<ActionResult & { customer?: { id: string; name: string; phone: string } }> {
  const supabase = await createClient();
  const { data, error } = await supabase.schema("public").rpc("find_customer_by_phone", { p_phone: phone.trim() });
  if (error) return explain("find_customer_by_phone", error);
  const row = data?.[0];
  if (!row) return { error: "No customer is registered with that phone number. Ask them to sign up first." };
  return { customer: { id: row.id, name: row.username ?? "", phone: row.phone ?? "" } };
}

export async function adjustPoints(
  customerId: string,
  delta: number,
  reason: string
): Promise<ActionResult & { balance?: number }> {
  if (!Number.isInteger(delta) || delta === 0) return { error: "Enter a whole number, not 0." };
  if (!reason.trim()) return { error: "A reason is required." };
  const supabase = await createClient();
  const { data, error } = await supabase.schema("public").rpc("loyalty_adjust_points", {
    p_app: APP,
    p_customer: customerId,
    p_delta: delta,
    p_reason: reason.trim(),
  });
  if (error) return explain("loyalty_adjust_points", error);
  refresh();
  return { balance: Number(data ?? 0) };
}

/** For the nav badge: polled from the browser, read on the server. */
export async function pendingPointsCount(): Promise<number | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.schema("public").rpc("loyalty_pending_count", { p_app: APP });
  if (error) return null;
  return Number(data ?? 0);
}
