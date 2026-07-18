import { createClient } from "@/lib/supabase/server";
import type { AppSettings } from "@/lib/types/database";

export async function getSettings(): Promise<AppSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").select("*").single();
  if (error || !data) {
    // Falls back to sane defaults so a not-yet-configured DB doesn't crash the login screen.
    return {
      id: true,
      business_name: "MyaThida Billiards",
      currency: "MMK",
      hourly_rate: 5000,
      min_minutes: 30,
      increment_minutes: 10,
    };
  }
  return data;
}
