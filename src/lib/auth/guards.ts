import { cache } from "react";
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
  // getClaims() verifies the JWT locally (no GoTrue round trip) when the
  // project has asymmetric signing keys enabled, unlike getUser(). The RPC
  // below is the actual authorization check either way — this only supplies
  // userId for the caller.
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData) return { error: "Not signed in." };

  // Rank is per business now: billiards.is_superadmin() reads the shared
  // app_access grants, so a global superadmin and a billiards-only superadmin
  // both pass, while a futsal admin does not. The admins table is still the
  // local staff directory (foreign keys depend on it) but its role column is
  // no longer authoritative.
  const { data: isSuper, error } = await supabase.rpc("is_superadmin");
  if (error || isSuper !== true) return { error: "Only superadmins can do this." };

  return { userId: claimsData.claims.sub };
}

/**
 * Same shape as requireSuperadmin() but for actions any active admin may
 * take — restocking, toggling a menu item's availability, correcting a
 * session's minutes. Still asks Postgres fresh every time rather than
 * reusing isSuperadmin()'s cached answer below: this gates a mutation.
 */
export async function requireActiveAdmin(): Promise<GuardResult> {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData) return { error: "Not signed in." };

  const { data: isActive, error } = await supabase.rpc("is_active_admin");
  if (error || isActive !== true) return { error: "Only active staff can do this." };

  return { userId: claimsData.claims.sub };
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
 *
 * React request-scoped cache(): (app)/layout.tsx calls this to decide the
 * nav, and reports/menu/history pages under it call it again for the same
 * question — without memoizing, every one of those was a second is_superadmin
 * RPC round trip on the same request. Not applied to requireSuperadmin()
 * above: that one gates a mutation and must re-ask Postgres fresh every time,
 * never reuse an answer from earlier in the same request.
 */
export const isSuperadmin = cache(async (): Promise<boolean> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("is_superadmin");
  return !error && data === true;
});
