import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { AppSettings } from "@/lib/types/database";

// Request-scoped memoization — see the comment on getCurrentAdmin in
// src/lib/data/admin.ts. (app)/layout.tsx and the page under it both call
// this on dashboard/session/settings loads.
export const getSettings = cache(async (): Promise<AppSettings> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").select("*").single();
  if (error || !data) {
    // Falls back to sane defaults so a not-yet-configured DB doesn't crash the login screen.
    return {
      id: true,
      business_name: "MyaThida Billiard & Snooker Club",
      currency: "MMK",
      hourly_rate: 5000,
      min_minutes: 30,
      increment_minutes: 10,
      grace_minutes: 5,
    };
  }
  // Defensive default so a DB that hasn't yet run the grace migration doesn't
  // feed `undefined` into computeBill (which would produce NaN estimates).
  return { ...data, grace_minutes: data.grace_minutes ?? 5 };
});
