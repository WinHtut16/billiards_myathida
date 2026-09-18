import { createClient } from "@/lib/supabase/server";
import { fetchAllPages } from "@/lib/data/paging";
import type { Admin } from "@/lib/types/database";

export async function getAdmins(): Promise<Admin[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("admins").select("*").eq("is_active", true).order("created_at");
  return data ?? [];
}

/**
 * id -> name for every admin ever, including deleted/inactive ones — reports
 * need to resolve who opened/closed a historical session regardless of
 * current status. Paged past the 1000-row cap for staff turnover history.
 */
export async function getAdminNameMap(): Promise<Record<string, string>> {
  const supabase = await createClient();
  const rows = await fetchAllPages<{ id: string; full_name: string }>((from, to) =>
    supabase.from("admins").select("id, full_name").order("id").range(from, to)
  );
  return Object.fromEntries(rows.map((a) => [a.id, a.full_name]));
}
