import { createClient } from "@/lib/supabase/server";
import type { PoolTable } from "@/lib/types/database";

export async function getActiveTables(): Promise<PoolTable[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("pool_tables")
    .select("*")
    .eq("is_active", true)
    .order("display_order");
  return data ?? [];
}

export async function getAllTables(): Promise<PoolTable[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("pool_tables").select("*").order("display_order");
  return data ?? [];
}
