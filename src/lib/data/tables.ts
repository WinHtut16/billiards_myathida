import { cache } from "react";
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

// Request-scoped memoization — see the comment on getCurrentAdmin in
// src/lib/data/admin.ts.
export const getAllTables = cache(async (): Promise<PoolTable[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("pool_tables").select("*").order("display_order");
  return data ?? [];
});
