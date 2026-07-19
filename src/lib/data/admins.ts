import { createClient } from "@/lib/supabase/server";
import type { Admin } from "@/lib/types/database";

export async function getAdmins(): Promise<Admin[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("admins").select("*").eq("is_active", true).order("created_at");
  return data ?? [];
}

/** id -> name for every admin ever, including deleted/inactive ones — reports need to resolve who opened/closed a historical session regardless of current status. */
export async function getAdminNameMap(): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("admins").select("id, full_name");
  return Object.fromEntries((data ?? []).map((a) => [a.id, a.full_name]));
}
