"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { isValidMyanmarPhone, normalizePhone, phoneToEmail } from "@/lib/phone";

export interface ActionResult {
  error?: string;
}

/**
 * Admin creation/reset/toggle use the service-role client, which bypasses
 * RLS — so authorization has to be checked here in code rather than left
 * to Postgres.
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

export async function createAdmin(formData: FormData): Promise<ActionResult & { tempPassword?: string }> {
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  const fullName = String(formData.get("name_en") ?? "").trim();
  const phone = normalizePhone(String(formData.get("phone") ?? ""));
  if (!fullName || !phone) return { error: "Name and phone number are required." };
  if (!isValidMyanmarPhone(phone)) return { error: "Enter a valid phone number." };

  const service = createServiceClient();
  const tempPassword = randomBytes(9).toString("base64url");

  // Admins have no real email — a synthetic one is used as the Auth identity.
  // No confirmation/reset email can reach it, so the temp password is shown
  // once in the UI for the superadmin to relay directly.
  const { data, error } = await service.auth.admin.createUser({
    email: phoneToEmail(phone),
    password: tempPassword,
    email_confirm: true,
  });
  if (error || !data.user) {
    return { error: error?.message ?? "Could not create the account." };
  }

  const { error: insertError } = await service.from("admins").insert({
    id: data.user.id,
    full_name: fullName,
    phone,
    role: "admin",
    created_by: guard.userId,
  });
  if (insertError) return { error: insertError.message };

  revalidatePath("/admins");
  return { tempPassword };
}

export async function resetAdminPassword(adminId: string, newPassword: string): Promise<ActionResult> {
  const guard = await requireSuperadmin();
  if (guard.error) return guard;

  if (newPassword.length < 8) return { error: "Password must be at least 8 characters." };

  const service = createServiceClient();
  const { error } = await service.auth.admin.updateUserById(adminId, { password: newPassword });
  if (error) return { error: error.message };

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

/** Self-service profile edit (name + phone) for the signed-in admin/superadmin. */
export async function updateOwnProfile(formData: FormData): Promise<ActionResult> {
  const fullName = String(formData.get("full_name") ?? "").trim();
  const phoneRaw = String(formData.get("phone") ?? "").trim();
  if (!fullName) return { error: "Name is required." };

  let phone: string | null = null;
  if (phoneRaw) {
    phone = normalizePhone(phoneRaw);
    if (!isValidMyanmarPhone(phone)) return { error: "Enter a valid phone number." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("update_own_profile", { p_full_name: fullName, p_phone: phone });
  if (error) return { error: error.message };

  revalidatePath("/account");
  return {};
}
