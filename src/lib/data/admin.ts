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
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase.from("admins").select("*").eq("id", user.id).single();
  return data ?? null;
});
