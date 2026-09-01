import { createClient } from "@/lib/supabase/server";
import type { OrderItem, Session } from "@/lib/types/database";

export async function getActiveSessions(): Promise<(Session & { order_items: OrderItem[] })[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sessions")
    .select("*, order_items(*)")
    .eq("status", "active")
    .order("created_at", { referencedTable: "order_items", ascending: true });
  return (data as unknown as (Session & { order_items: OrderItem[] })[]) ?? [];
}

export async function getSessionDetail(
  sessionId: string
): Promise<(Session & { order_items: OrderItem[] }) | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sessions")
    .select("*, order_items(*)")
    .eq("id", sessionId)
    .order("created_at", { referencedTable: "order_items", ascending: true })
    .single();

  // Do not swallow this. The caller redirects to /dashboard when it gets null,
  // so a broken query and a genuinely missing session look identical from the
  // outside - the page just bounces with nothing to say why. PGRST116 is the
  // real "no rows" case (including a row hidden by RLS); anything else is a
  // fault worth seeing. Same lesson as the is_active_admin RPC.
  if (error && error.code !== "PGRST116") {
    console.error(
      "[billiards] getSessionDetail failed:",
      error.code,
      error.message,
      error.details ?? "",
      error.hint ?? ""
    );
  } else if (error) {
    console.warn("[billiards] getSessionDetail: no visible row for", sessionId);
  }

  return (data as unknown as (Session & { order_items: OrderItem[] }) | null) ?? null;
}

/**
 * Closed sessions with their order lines, most recent first. Used by /reports.
 * `from`/`to` (ISO timestamps) are both optional — omit both for all-time.
 */
export async function getClosedSessions(opts?: {
  from?: string;
  to?: string;
}): Promise<(Session & { order_items: OrderItem[] })[]> {
  const supabase = await createClient();
  let query = supabase
    .from("sessions")
    .select("*, order_items(*)")
    .eq("status", "closed")
    .order("paid_at", { ascending: false });
  if (opts?.from) query = query.gte("paid_at", opts.from);
  if (opts?.to) query = query.lt("paid_at", opts.to);
  const { data } = await query;
  return (data as unknown as (Session & { order_items: OrderItem[] })[]) ?? [];
}

export interface AllTimeSummary {
  revenue: number;
  sessions: number;
  avgPerSession: number;
  timeRevenue: number;
  foodRevenue: number;
}

/** Lightweight all-time aggregate (no order_items join) for the always-on all-time KPI row. */
export async function getAllTimeSummary(): Promise<AllTimeSummary> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sessions")
    .select("total, time_charge, food_total")
    .eq("status", "closed");
  const rows = data ?? [];
  const revenue = rows.reduce((a, s) => a + (s.total ?? 0), 0);
  const timeRevenue = rows.reduce((a, s) => a + (s.time_charge ?? 0), 0);
  const foodRevenue = rows.reduce((a, s) => a + (s.food_total ?? 0), 0);
  return {
    revenue,
    sessions: rows.length,
    avgPerSession: rows.length ? Math.round(revenue / rows.length) : 0,
    timeRevenue,
    foodRevenue,
  };
}

/** Preview a bulk-delete range: how many closed sessions and how much revenue would be removed. */
export async function previewClosedSessionsRange(
  from: string | null,
  to: string
): Promise<{ count: number; revenue: number }> {
  const supabase = await createClient();
  let query = supabase.from("sessions").select("total").eq("status", "closed").lt("paid_at", to);
  if (from) query = query.gte("paid_at", from);
  const { data } = await query;
  const rows = data ?? [];
  return { count: rows.length, revenue: rows.reduce((a, s) => a + (s.total ?? 0), 0) };
}
