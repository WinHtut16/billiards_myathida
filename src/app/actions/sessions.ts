"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireActiveAdmin, requireSuperadmin } from "@/lib/auth/guards";
import { previewClosedSessionsRange } from "@/lib/data/sessions";
import { mapPointRule, pointsFor, type SessionCustomer } from "@/lib/points";
import type { OrderItem, PaymentMethod, Session, TableState } from "@/lib/types/database";

export interface ActionResult {
  error?: string;
}

type RpcError = { code?: string; message: string };

/**
 * Database errors to a sentence staff can act on. The SQL functions already
 * raise plain sentences; this only catches "the function is not there yet",
 * which means the owner has not run the migration this screen needs.
 */
function explain(error: RpcError): string {
  if (error.code === "PGRST202" || error.code === "42883") {
    return "This needs the latest database update (billiards-gaming-parity-migration.sql). Ask the owner to run it.";
  }
  return error.message;
}

/**
 * Start a table through billiards.open_session: row lock, a frozen copy of
 * today's rate card on the session, and plain-language refusals ("Table 2
 * already has a session running."). Same as the game shop's Start session.
 */
export async function startSession(
  tableId: string,
  label?: string | null
): Promise<ActionResult & { sessionId?: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_session", {
    p_table_id: tableId,
    p_label: label?.trim() || null,
  });

  if (error && (error.code === "PGRST202" || error.code === "42883")) {
    // The migration has not run yet: fall back to the old direct insert so
    // the till keeps working. Remove once the owner confirms it is applied.
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
    if (claimsError || !claimsData) return { error: "Not signed in." };
    const { data: row, error: insertError } = await supabase
      .from("sessions")
      .insert({ table_id: tableId, opened_by: claimsData.claims.sub })
      .select("id")
      .single();
    if (insertError) return { error: "This table already has an active session." };
    return { sessionId: row.id };
  }
  if (error) return { error: explain(error) };

  // No revalidatePath here on purpose: the caller immediately router.push()s
  // to the new session screen (see Dashboard.tsx handleStart), so re-rendering
  // the dashboard here would just be discarded work paid for on every click.
  // useAutoRefresh() picks up the dashboard's new state when the user returns.
  return { sessionId: data };
}

/**
 * Type in a session nobody started (billiards.record_session). Only the
 * table, minutes, menu item ids and quantities are sent; the database prices
 * everything. Refused while that table has a timer running.
 */
export async function recordSession(input: {
  tableId: string;
  minutes: number;
  items: { menuItemId: string; qty: number }[];
  label?: string | null;
  /** Registered customer's phone, to earn points. Optional. */
  customerPhone?: string | null;
}): Promise<ActionResult & { total?: number; earned?: Earned; field?: "phone"; customerWarning?: string }> {
  const guard = await requireActiveAdmin();
  if (guard.error) return guard;
  if (!Number.isInteger(input.minutes) || input.minutes <= 0) {
    return { error: "Enter a session length in whole minutes." };
  }

  const supabase = await createClient();

  // Check the phone BEFORE taking the sale: a mistyped number stops the save
  // and staff fix only the phone, instead of a recorded session with no
  // customer and no way to add one later.
  const phone = input.customerPhone?.trim();
  if (phone) {
    const { data: found, error: lookupError } = await supabase
      .schema("public")
      .rpc("find_customer_by_phone", { p_phone: phone });
    if (lookupError) return { error: lookupError.message, field: "phone" };
    if (!found || found.length === 0) {
      return { error: "No customer is registered with that phone number. Ask them to sign up first.", field: "phone" };
    }
  }

  const { data: id, error } = await supabase.rpc("record_session", {
    p_table_id: input.tableId,
    p_minutes: input.minutes,
    p_items: input.items.filter((i) => i.qty > 0),
    p_label: input.label?.trim() || null,
  });
  if (error) return { error: explain(error) };

  const { data: row } = await supabase.from("sessions").select("total").eq("id", id).single();
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  const total = row?.total ?? undefined;
  if (!phone) return { total };

  // The sale is recorded whatever happens next: points must not undo money
  // already taken. The phone was checked above, so this rarely fails.
  const attach = await setSessionCustomer(id, phone);
  if (attach.error) return { total, customerWarning: attach.error };
  return attach.customer
    ? { total, earned: { points: attach.points ?? 0, customerName: attach.customer.name } }
    : { total };
}

/**
 * Drinks/snacks sold to someone who is not playing: a closed session with no
 * table and no time, through billiards.record_counter_sale. Only ids and
 * quantities are sent; the database prices the lines and takes the stock.
 * No customer and no payment method (client decision).
 */
export async function recordCounterSale(input: {
  items: { menuItemId: string; qty: number }[];
  label?: string | null;
}): Promise<ActionResult & { total?: number }> {
  const guard = await requireActiveAdmin();
  if (guard.error) return guard;
  const items = input.items.filter((i) => Number.isInteger(i.qty) && i.qty > 0);
  if (items.length === 0) return { error: "Add at least one item." };

  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("record_counter_sale", {
    p_items: items,
    p_label: input.label?.trim() || null,
  });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") {
      return { error: "This needs the latest database update (billiards-counter-sale-migration.sql). Ask the owner to run it." };
    }
    return { error: error.message };
  }

  const { data: row } = await supabase.from("sessions").select("total").eq("id", id).single();
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  revalidatePath("/reports/history");
  revalidatePath("/menu");
  return { total: row?.total ?? undefined };
}

/** Points a closed or typed-in session gave its customer, for the toast. */
export type Earned = { points: number; customerName: string };

/**
 * Attach a registered customer (by phone) to a session so it earns points,
 * or remove them with an empty phone. Entering the same phone again re-syncs
 * the points - the repair path if they failed at checkout. The database's
 * messages are already written for the counter, so they pass through.
 */
export async function setSessionCustomer(
  sessionId: string,
  phone: string | null
): Promise<ActionResult & { customer?: SessionCustomer | null; points?: number }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("set_session_customer", {
    p_session_id: sessionId,
    p_phone: phone?.trim() || null,
  });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") {
      return { error: "Points need the latest database update (billiards-points-migration.sql). Ask the owner to run it." };
    }
    return { error: error.message };
  }

  revalidatePath(`/session/${sessionId}`);
  // Also used on finished sessions, from the history receipt.
  revalidatePath("/reports", "layout");
  revalidatePath("/points", "layout");
  return {
    customer: data.customer_id
      ? { id: data.customer_id, name: data.username ?? "", phone: data.phone ?? "" }
      : null,
    points: Number(data.points ?? 0),
  };
}

/**
 * Cancel a running session (billiards.cancel_active_session): reason
 * required, food goes back on the shelf, nothing is charged, an audit row is
 * kept and the session is removed. Same as the game shop.
 */
export async function cancelActiveSession(sessionId: string, reason: string): Promise<ActionResult> {
  if (reason.trim() === "") return { error: "A reason is required." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_active_session", {
    p_session_id: sessionId,
    p_reason: reason.trim(),
  });
  if (error) return { error: explain(error) };

  revalidatePath("/dashboard");
  return {};
}

/** Manual table chip: free / reserved / occupied. Refused while a timer runs. */
export async function setTableState(tableId: string, state: TableState): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_table_state", { p_table_id: tableId, p_state: state });
  if (error) return { error: explain(error) };
  revalidatePath("/dashboard");
  return {};
}

export type FoodChange =
  | { kind: "add"; menu_item_id: string; qty: number }
  | { kind: "remove"; order_item_id: string }
  | { kind: "set_qty"; order_item_id: string; qty: number };

/**
 * Fix the food on a closed session (billiards.edit_session_food): any active
 * admin, one reason for the whole batch, stock moves with it, the first food
 * total is kept. Returns the session with its new order lines.
 */
export async function editSessionFood(
  sessionId: string,
  changes: FoodChange[],
  reason: string
): Promise<ActionResult & { session?: Session & { order_items: OrderItem[] } }> {
  const guard = await requireActiveAdmin();
  if (guard.error) return guard;
  if (changes.length === 0) return { error: "Nothing changed." };
  if (reason.trim() === "") return { error: "A reason is required." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("edit_session_food", {
    p_session_id: sessionId,
    p_changes: changes,
    p_reason: reason.trim(),
  });
  if (error) return { error: explain(error) };

  const { data } = await supabase
    .from("sessions")
    .select("*, order_items(*)")
    .eq("id", sessionId)
    .order("created_at", { referencedTable: "order_items", ascending: true })
    .single();

  revalidatePath("/reports");
  revalidatePath("/reports/history");
  return { session: (data as unknown as Session & { order_items: OrderItem[] }) ?? undefined };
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
): Promise<ActionResult & { total?: number; earned?: Earned }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("checkout_session", {
    p_session_id: sessionId,
    p_payment_method: paymentMethod,
    p_waive_blocks: waiveBlocks,
  });
  if (error) return { error: explain(error) };

  revalidatePath("/dashboard");
  revalidatePath("/reports");
  // The amount the database actually charged, not the screen's estimate -
  // and the points it gave, from the billed minutes and the frozen rule.
  const earned =
    data?.customer_id && data.customer_name
      ? { points: pointsFor(Number(data.billed_minutes ?? 0), mapPointRule(data.points_rule)), customerName: data.customer_name }
      : undefined;
  return { total: data?.total ?? undefined, earned };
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
  if (error) return { error: explain(error) };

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

