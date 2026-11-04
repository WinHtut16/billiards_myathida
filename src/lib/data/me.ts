import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getCurrentAdmin } from "@/lib/data/admin";
import { getSettings } from "@/lib/data/settings";
import { isSuperadmin } from "@/lib/auth/guards";

export interface Me {
  fullName: string;
  isActive: boolean;
  isSuperadmin: boolean;
  businessName: string;
}

/**
 * Perf, supabase/migrations/0007_me_rpc.sql: (app)/layout.tsx used to run 3
 * reads in parallel (getCurrentAdmin, getSettings, isSuperadmin) to answer 4
 * questions, costing 4 round trips 2 waves deep (the admins select needs the
 * user id first) on every render, every action revalidation, and every 10s
 * useAutoRefresh() poll tick. billiards.me() answers all 4 in one row.
 *
 * Falls back to the original 3-call path when the RPC isn't deployed yet
 * (42883 = Postgres "function does not exist", PGRST202 = PostgREST's schema
 * cache hasn't picked it up) — same defensive-migration pattern as
 * getAllTimeSummary() and getSettings(). Remove the fallback once the owner
 * confirms 0007_me_rpc.sql has been run.
 *
 * React request-scoped cache(): (app)/layout.tsx is the only caller today,
 * but this is memoized the same way getCurrentAdmin/getSettings/isSuperadmin
 * already were, so a second caller added later can't reintroduce the
 * round trip this migration removed.
 */
export const getMe = cache(async (): Promise<Me | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("me", {});

  if (!error) {
    if (!data) return null;
    return {
      fullName: data.full_name,
      isActive: data.is_active,
      isSuperadmin: data.is_superadmin,
      businessName: data.business_name,
    };
  }

  if (error.code !== "42883" && error.code !== "PGRST202") {
    console.error(
      "[billiards] me() RPC failed for a reason OTHER than 'not deployed yet' — falling back to the 3-call" +
        " path to keep the app alive, but this needs investigating:",
      error.code,
      error.message,
      error.details ?? "",
      error.hint ?? ""
    );
  }

  const [admin, settings, superadmin] = await Promise.all([
    getCurrentAdmin(),
    getSettings(),
    isSuperadmin(),
  ]);
  if (!admin) return null;

  return {
    fullName: admin.full_name,
    isActive: admin.is_active,
    isSuperadmin: superadmin,
    businessName: settings.business_name,
  };
});
