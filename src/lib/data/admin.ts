import { createClient } from "@/lib/supabase/server";
import type { Admin } from "@/lib/types/database";

export async function getCurrentAdmin(): Promise<Admin | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase.from("admins").select("*").eq("id", user.id).single();
  return data ?? null;
}
