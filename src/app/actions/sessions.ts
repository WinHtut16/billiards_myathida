"use server";

import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { requireSuperadmin } from "@/lib/auth/guards";
import { previewClosedSessionsRange } from "@/lib/data/sessions";
import type { PaymentMethod, Session } from "@/lib/types/database";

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

/**
 * Checkout-time billing correction: any active admin (same trust level as
 * checkout_session/the 1-block waive — the admin catching their own mistake
 * in the moment). Zeroes the time charge, keeps any real food revenue,
 * requires a reason. `voidFood` additionally zeroes food_total and restocks
 * every order_items line — for the edge case where the whole session (food
 * included) was a mistake. See supabase/migrations/0006_void_session_time.sql.
 */
export async function voidActiveSession(
  sessionId: string,
  paymentMethod: PaymentMethod,
  reason: string,
  voidFood = false
): Promise<ActionResult & { session?: Session }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("void_active_session", {
    p_session_id: sessionId,
    p_payment_method: paymentMethod,
    p_reason: reason,
    p_void_food: voidFood,
  });
  if (error) return { error: error.message };

  revalidatePath("/dashboard");
  revalidatePath("/reports");
  return { session: data ?? undefined };
}

/**
 * Retroactive correction for a mistake only noticed after checkout (report
 * review, days later) — superadmin-only. Same zero-time-charge fix, applied
 * to an already-closed session that hasn't been corrected yet. `voidFood`
 * additionally zeroes food_total and restocks the order.
 */
export async function voidClosedSessionTime(
  sessionId: string,
  reason: string,
  voidFood = false
): Promise<ActionResult & { session?: Session }> {
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("void_closed_session_time", {
    p_session_id: sessionId,
    p_reason: reason,
    p_void_food: voidFood,
  });
  if (error) return { error: error.message };

  revalidatePath("/reports");
  revalidatePath("/reports/history");
  return { session: data ?? undefined };
}

/** Superadmin-only: how many closed sessions + how much revenue a bulk-delete range would remove. */
export async function previewBulkDelete(
  from: string | null,
  to: string
): Promise<ActionResult & { count?: number; revenue?: number }> {
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  return previewClosedSessionsRange(from, to);
}

/**
 * Superadmin-only, permanent: hard-deletes closed sessions in the given range
 * to reclaim space (free Supabase tier), after the owner has exported/backed
 * up elsewhere. order_items cascade automatically (FK is `on delete cascade`);
 * stock_movements.session_id has no cascade, so it's nulled out first to avoid
 * a FK violation — the stock ledger itself stays, just loses the session link.
 */
export async function deleteBulkSessions(
  from: string | null,
  to: string
): Promise<ActionResult & { deleted?: number }> {
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  const toDate = new Date(to);
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  if (Number.isNaN(toDate.getTime()) || toDate > sevenDaysAgo) {
    return { error: "Cutoff must be at least 7 days in the past." };
  }

  const service = createServiceClient();
  let idQuery = service.from("sessions").select("id").eq("status", "closed").lt("paid_at", to);
  if (from) idQuery = idQuery.gte("paid_at", from);
  const { data: rows, error: selectError } = await idQuery;
  if (selectError) return { error: selectError.message };

  const ids = (rows ?? []).map((r) => r.id);
  if (ids.length === 0) return { deleted: 0 };

  const { error: nullError } = await service.from("stock_movements").update({ session_id: null }).in("session_id", ids);
  if (nullError) return { error: nullError.message };

  const { error: deleteError } = await service.from("sessions").delete().in("id", ids);
  if (deleteError) return { error: deleteError.message };

  revalidatePath("/reports");
  revalidatePath("/reports/history");
  return { deleted: ids.length };
}
