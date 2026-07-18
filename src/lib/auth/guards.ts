import { createClient } from "@/lib/supabase/server";

export interface GuardResult {
  error?: string;
  userId?: string;
}

/**
 * Service-role actions (admin create/delete/reset, menu item edit/delete)
 * bypass RLS, so authorization has to be checked here in code rather than
 * left to Postgres.
 */
export async function requireSuperadmin(): Promise<GuardResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const { data: admin } = await supabase.from("admins").select("role").eq("id", user.id).single();
  if (admin?.role !== "superadmin") return { error: "Only superadmins can do this." };

  return { userId: user.id };
}
