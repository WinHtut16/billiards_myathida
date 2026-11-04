"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireActiveAdmin, requireSuperadmin } from "@/lib/auth/guards";
import { previewClosedSessionsRange } from "@/lib/data/sessions";
import type { PaymentMethod, Session } from "@/lib/types/database";

export interface ActionResult {
  error?: string;
}

export async function startSession(tableId: string): Promise<ActionResult & { sessionId?: string }> {
  const supabase = await createClient();
  // getClaims() verifies the JWT locally (no GoTrue round trip) when the
  // project has asymmetric signing keys enabled, unlike getUser(). We only
  // need the id for opened_by -- RLS (sessions_insert ... with check
  // is_active_admin()) is the real authorization check, not this.
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData) return { error: "Not signed in." };

  const { data, error } = await supabase
    .from("sessions")
    .insert({ table_id: tableId, opened_by: claimsData.claims.sub })
    .select("*")
    .single();

  if (error) {
    // Unique violation means another device already started this table.
    return { error: "This table already has an active session." };
  }

  // No revalidatePath here on purpose: the caller immediately router.push()s
  // to the new session screen (see Dashboard.tsx handleStart), so re-rendering
  // the dashboard here would just be discarded work paid for on every click.
  // useAutoRefresh() picks up the dashboard's new state when the user returns.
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

/**
 * Re-price a closed session by correcting its duration — any active admin,
 * same trust level as checkout/the 1-block waive. The RPC re-derives
 * billed_minutes/time_charge through the same billing rule and keeps the
 * original figures. Voiding a session outright (voidClosedSessionTime,
 * above) stays a separate, superadmin-only path. Not available until
 * billiards-correct-session-migration.sql has been run — PGRST202 (function
 * not found in the PostgREST schema cache) is mapped to a plain sentence
 * rather than the raw Postgres error.
 */
export async function correctSession(
  sessionId: string,
  minutes: number,
  reason: string
): Promise<ActionResult & { session?: Session }> {
  const guard = await requireActiveAdmin();
  if (guard.error) return guard;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("correct_session", {
    p_session_id: sessionId,
    p_minutes: minutes,
    p_reason: reason,
  });
  if (error) {
    if (error.code === "PGRST202") return { error: "Session correction is not available yet." };
    return { error: error.message };
  }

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

  // One RPC, not three statements. This used to select the ids, null out the
  // stock links, then delete - each its own round trip, any of which could fail
  // with the others already applied. delete_closed_sessions() does all of it
  // plus the audit entry in a single transaction, so the log can never claim a
  // deletion that did not happen, and the "at least 7 days old" guard now lives
  // where it cannot be walked around by calling the table directly.
  //
  // Signed-in client, not the service role: the function is SECURITY DEFINER,
  // so it needs no elevated key, and auth.uid() inside it is the real person -
  // which is what ends up in the audit row.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("delete_closed_sessions", {
    p_to: to,
    p_from: from,
  });
  if (error) return { error: error.message };

  revalidatePath("/reports");
  revalidatePath("/reports/history");
  return { deleted: data ?? 0 };
}

