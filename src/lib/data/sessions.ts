import { createClient } from "@/lib/supabase/server";
import { fetchAllPages } from "@/lib/data/paging";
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
 *
 * Paged past PostgREST's 1000-row cap (see fetchAllPages) — a hall open long
 * enough to have >1000 closed sessions in the requested window used to have
 * its all-time/month reports silently truncate with no error. `id` is a
 * secondary sort so a page boundary landing mid-tie on `paid_at` can't skip
 * or duplicate a row.
 */
export async function getClosedSessions(opts?: {
  from?: string;
  to?: string;
}): Promise<(Session & { order_items: OrderItem[] })[]> {
  const supabase = await createClient();
  const rows = await fetchAllPages<Session & { order_items: OrderItem[] }>((from, to) => {
    let query = supabase
      .from("sessions")
      .select("*, order_items(*)")
      .eq("status", "closed")
      .order("paid_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);
    if (opts?.from) query = query.gte("paid_at", opts.from);
    if (opts?.to) query = query.lt("paid_at", opts.to);
    return query as unknown as PromiseLike<{
      data: (Session & { order_items: OrderItem[] })[] | null;
      error: { message: string } | null;
    }>;
  });
  return rows;
}

/**
 * Total revenue of closed sessions since `from` (ISO timestamp, omit for
 * all-time) — `total` only, no order_items join. Used for the dashboard's
 * "today" KPI, which useAutoRefresh re-fetches every 10s: getClosedSessions's
 * full session + order_items shape was overkill for a single sum and meant
 * every poll tick pulled every line item of every session closed today for a
 * number nothing downstream used. Paged past the 1000-row cap — see
 * fetchAllPages.
 */
export async function getRevenueSince(from?: string): Promise<number> {
  const supabase = await createClient();
  const rows = await fetchAllPages<{ total: number | null }>((pFrom, pTo) => {
    let query = supabase.from("sessions").select("total").eq("status", "closed").order("id").range(pFrom, pTo);
    if (from) query = query.gte("paid_at", from);
    return query;
  });
  return rows.reduce((sum, s) => sum + (s.total ?? 0), 0);
}

export interface AllTimeSummary {
  revenue: number;
  /** Table sessions only. Counter sales are counted in `counterSales`. */
  sessions: number;
  /** Drinks/snacks sales with no table (billiards-counter-sale-migration.sql). */
  counterSales: number;
  avgPerSession: number;
  timeRevenue: number;
  foodRevenue: number;
}

/**
 * Lightweight all-time aggregate (no order_items join) for the always-on
 * all-time KPI row.
 *
 * Tries billiards.sessions_summary() first (supabase/perf-rls-initplan-
 * migration.sql) — one row summed in Postgres instead of every closed
 * session's total/time_charge/food_total pulled to JS and paged past the
 * 1000-row cap. That migration has NOT been confirmed applied to production
 * yet, so this falls back to the old paged-sum path — but ONLY on 42883
 * (Postgres's "undefined_function"), the specific, expected shape of "the
 * migration hasn't run here yet." Any other error still falls back — a wrong
 * number would be worse than a crashed KPI card — but is logged as an error,
 * not a warning: 42883 is a known, temporary state; anything else (RLS
 * denying a call that should be allowed, a network fault, a typo'd column)
 * is a real bug quietly wearing the slow path as a mask, and must not go
 * unnoticed the way an unconditional catch-all would let it.
 */
export async function getAllTimeSummary(): Promise<AllTimeSummary> {
  const supabase = await createClient();

  const { data: viaRpc, error: rpcError } = await supabase.rpc("sessions_summary", {});
  if (!rpcError && viaRpc) {
    // table_revenue arrives with billiards-counter-sale-migration.sql. Before
    // that runs there are no counter sales, so revenue is the same number.
    const tableRevenue = viaRpc.table_revenue ?? viaRpc.revenue;
    return {
      revenue: viaRpc.revenue,
      sessions: viaRpc.session_count,
      counterSales: viaRpc.counter_count ?? 0,
      avgPerSession: viaRpc.session_count ? Math.round(tableRevenue / viaRpc.session_count) : 0,
      timeRevenue: viaRpc.time_revenue,
      foodRevenue: viaRpc.food_revenue,
    };
  }
  if (rpcError?.code === "42883") {
    console.warn(
      "[billiards] sessions_summary RPC not deployed yet (42883), falling back to paged sum:",
      rpcError.message
    );
  } else if (rpcError) {
    console.error(
      "[billiards] sessions_summary RPC failed for a reason OTHER than 'not deployed yet' — falling back to the" +
        " paged sum to keep the page alive, but this needs investigating:",
      rpcError.code,
      rpcError.message,
      rpcError.details ?? "",
      rpcError.hint ?? ""
    );
  }

  const rows = await fetchAllPages<{
    table_id: string | null;
    total: number | null;
    time_charge: number | null;
    food_total: number | null;
  }>(
    (from, to) =>
      supabase
        .from("sessions")
        .select("table_id, total, time_charge, food_total")
        .eq("status", "closed")
        .order("id")
        .range(from, to)
  );
  const revenue = rows.reduce((a, s) => a + (s.total ?? 0), 0);
  const timeRevenue = rows.reduce((a, s) => a + (s.time_charge ?? 0), 0);
  const foodRevenue = rows.reduce((a, s) => a + (s.food_total ?? 0), 0);
  const tableRows = rows.filter((s) => s.table_id !== null);
  const tableRevenue = tableRows.reduce((a, s) => a + (s.total ?? 0), 0);
  return {
    revenue,
    sessions: tableRows.length,
    counterSales: rows.length - tableRows.length,
    avgPerSession: tableRows.length ? Math.round(tableRevenue / tableRows.length) : 0,
    timeRevenue,
    foodRevenue,
  };
}

/**
 * Preview a bulk-delete range: how many closed sessions and how much revenue
 * would be removed. Paged past the 1000-row cap — an unpaged count here used
 * to under-report both count and revenue for a range spanning >1000 sessions,
 * which is exactly the wrong direction to be wrong in before an irreversible
 * hard delete.
 */
export async function previewClosedSessionsRange(
  from: string | null,
  to: string
): Promise<{ count: number; revenue: number }> {
  const supabase = await createClient();
  const rows = await fetchAllPages<{ total: number | null }>((pFrom, pTo) => {
    let query = supabase
      .from("sessions")
      .select("total")
      .eq("status", "closed")
      .lt("paid_at", to)
      .order("id")
      .range(pFrom, pTo);
    if (from) query = query.gte("paid_at", from);
    return query;
  });
  return { count: rows.length, revenue: rows.reduce((a, s) => a + (s.total ?? 0), 0) };
}
