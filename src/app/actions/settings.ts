"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export interface ActionResult {
  error?: string;
}

export async function updateSettings(formData: FormData): Promise<ActionResult> {
  const businessName = String(formData.get("business_name") ?? "").trim();
  const hourlyRate = Number(formData.get("hourly_rate"));
  const minMinutes = Number(formData.get("min_minutes"));
  const incrementMinutes = Number(formData.get("increment_minutes"));
  const graceMinutes = Number(formData.get("grace_minutes"));

  if (
    !businessName ||
    [hourlyRate, minMinutes, incrementMinutes, graceMinutes].some((n) => !Number.isFinite(n) || n < 0)
  ) {
    return { error: "Please fill in all fields with valid numbers." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("app_settings")
    .update({
      business_name: businessName,
      hourly_rate: hourlyRate,
      min_minutes: minMinutes,
      increment_minutes: incrementMinutes,
      grace_minutes: graceMinutes,
    })
    .eq("id", true);

  if (error) return { error: error.message };
  revalidatePath("/settings");
  revalidatePath("/login");
  return {};
}

const MAX_TABLES = 7;

export async function addTable(): Promise<ActionResult> {
  const supabase = await createClient();
  const { count } = await supabase.from("pool_tables").select("*", { count: "exact", head: true });
  if ((count ?? 0) >= MAX_TABLES) {
    return { error: `You can have at most ${MAX_TABLES} tables.` };
  }

  const { error } = await supabase
    .from("pool_tables")
    .insert({ name: `Pool Table ${(count ?? 0) + 1}`, display_order: (count ?? 0) + 1 });

  if (error) return { error: error.message };
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return {};
}

export async function renameTable(tableId: string, name: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("pool_tables").update({ name }).eq("id", tableId);
  if (error) return { error: error.message };
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return {};
}

export async function toggleTableActive(tableId: string, isActive: boolean): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.from("pool_tables").update({ is_active: isActive }).eq("id", tableId);
  if (error) return { error: error.message };
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return {};
}
