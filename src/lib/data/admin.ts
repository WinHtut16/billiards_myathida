import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Admin } from "@/lib/types/database";

/**
 * React's request-scoped cache(): (app)/layout.tsx and several pages under it
 * each call this once per render, and without memoizing, every one of those
 * was a separate getUser() + admins select round trip to Sydney on the SAME
 * request. cache() dedupes by call site + args within one render pass only —
 * never across requests — so this stays as live as an uncached call.
 */
export const getCurrentAdmin = cache(async (): Promise<Admin | null> => {
  const supabase = await createClient();
  // getClaims() verifies the JWT locally (no GoTrue round trip) when the
  // project has asymmetric signing keys enabled, unlike getUser(). This was
  // the serial prefix in front of every render in the app (layout awaits this
  // before returning children), so cutting its own round trip matters here
  // more than almost anywhere else in the codebase.
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError || !claimsData) return null;

  const { data } = await supabase
    .from("admins")
    .select("*")
    .eq("id", claimsData.claims.sub)
    .single();
  return data ?? null;
});
