import { createClient } from "@/lib/supabase/server";
import type { Admin } from "@/lib/types/database";

export async function getAdmins(): Promise<Admin[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("admins").select("*").eq("is_active", true).order("created_at");
  return data ?? [];
}
