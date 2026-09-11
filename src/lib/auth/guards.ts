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

/**
 * The same question as requireSuperadmin(), asked for rendering rather than
 * for authorization: should this person see the superadmin controls?
 *
 * Pages used to read billiards.admins.role for this. That column is a mirror
 * written by grant_app_access() -- it is NOT the source of truth, and the db
 * tests assert as much ("local admins.role=superadmin confers nothing"). Any
 * drift between the mirror and public.app_access showed up as buttons that
 * were there and did nothing, or -- worse, now that stock is superadmin-only
 * -- buttons that were missing for someone who really is a superadmin.
 * Asking Postgres the same question the policy asks removes the gap.
 */
export async function isSuperadmin(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("is_superadmin");
  return !error && data === true;
}
