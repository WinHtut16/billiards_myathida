"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export interface ActionResult {
  error?: string;
}

/**
 * Admin creation/promotion use the service-role client, which bypasses RLS —
 * so authorization has to be checked here in code rather than left to Postgres.
 */
async function requireSuperadmin(): Promise<ActionResult & { userId?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in." };

  const { data: admin } = await supabase.from("admins").select("role").eq("id", user.id).single();
  if (admin?.role !== "superadmin") return { error: "Only superadmins can do this." };

  return { userId: user.id };
}

export async function createAdmin(formData: FormData): Promise<ActionResult> {
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  const fullName = String(formData.get("name_en") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  if (!fullName || !email) return { error: "Name and email are required." };

  const service = createServiceClient();
  const tempPassword = randomBytes(9).toString("base64url");

  const { data, error } = await service.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
  });
  if (error || !data.user) {
    return { error: error?.message ?? "Could not create the account." };
  }

  const { error: insertError } = await service.from("admins").insert({
    id: data.user.id,
    full_name: fullName,
    role: "admin",
    created_by: guard.userId,
  });
  if (insertError) return { error: insertError.message };

  // A real deployment would email `tempPassword` to the new admin (e.g. via
  // resetPasswordForEmail right after this) rather than surface it in the UI.
  await service.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"}/reset-password`,
  });

  revalidatePath("/admins");
  return {};
}

export async function promoteAdmin(adminId: string): Promise<ActionResult> {
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  const service = createServiceClient();
  const { error } = await service.from("admins").update({ role: "superadmin" }).eq("id", adminId);
  if (error) return { error: error.message };

  revalidatePath("/admins");
  return {};
}

export async function toggleAdminActive(adminId: string, isActive: boolean): Promise<ActionResult> {
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  const service = createServiceClient();
  const { error } = await service.from("admins").update({ is_active: isActive }).eq("id", adminId);
  if (error) return { error: error.message };

  revalidatePath("/admins");
  return {};
}
