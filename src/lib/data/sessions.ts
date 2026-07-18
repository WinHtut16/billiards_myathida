import { createClient } from "@/lib/supabase/server";
import type { OrderItem, Session } from "@/lib/types/database";

export async function getActiveSessions(): Promise<(Session & { order_items: OrderItem[] })[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sessions")
    .select("*, order_items(*)")
    .eq("status", "active");
  return (data as unknown as (Session & { order_items: OrderItem[] })[]) ?? [];
}

export async function getSessionDetail(
  sessionId: string
): Promise<(Session & { order_items: OrderItem[] }) | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("sessions")
    .select("*, order_items(*)")
    .eq("id", sessionId)
    .single();
  return (data as unknown as (Session & { order_items: OrderItem[] }) | null) ?? null;
}

/** Closed sessions with their order lines, most recent first. Used by /reports. */
export async function getClosedSessions(
  hoursAgo: number
): Promise<(Session & { order_items: OrderItem[] })[]> {
  const sinceIso = new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
  const supabase = await createClient();
  const { data } = await supabase
    .from("sessions")
    .select("*, order_items(*)")
    .eq("status", "closed")
    .gte("paid_at", sinceIso)
    .order("paid_at", { ascending: false });
  return (data as unknown as (Session & { order_items: OrderItem[] })[]) ?? [];
}
