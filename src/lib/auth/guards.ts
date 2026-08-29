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

  // Rank is per business now: billiards.is_superadmin() reads the shared
  // app_access grants, so a global superadmin and a billiards-only superadmin
  // both pass, while a futsal admin does not. The admins table is still the
  // local staff directory (foreign keys depend on it) but its role column is
  // no longer authoritative.
  const { data: isSuper, error } = await supabase.rpc("is_superadmin");
  if (error || isSuper !== true) return { error: "Only superadmins can do this." };

  return { userId: user.id };
}
