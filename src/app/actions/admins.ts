"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isValidMyanmarPhone, normalizePhone } from "@/lib/phone";

export interface ActionResult {
  error?: string;
}

/**
 * Creating, password-resetting and removing admins used to live here. They are
 * gone on purpose, not lost.
 *
 * createAdmin() made accounts that could not sign in ANYWHERE. It wrote an Auth
 * user plus a `billiards.admins` row - which was the whole of an identity back
 * when billiards was a standalone app - but the shared hub gates every admin
 * route on public.profiles.role, and nothing here wrote that row. The account
 * was then bounced off every screen in all three systems, and because it keyed
 * the login on the phone number rather than a username, the only symptom anyone
 * saw was "Invalid credentials".
 *
 * resetAdminPassword() and deleteAdmin() were a different problem: they reached
 * the SHARED auth account through the service role, so a billiards superadmin
 * could have changed the password of someone who also runs futsal - straight
 * through the per-business isolation the client asked for.
 *
 * All three now live at /admin/staff on the hub, where provision_admin() and
 * grant_app_access() write every row an account needs in one transaction and
 * Postgres checks can_manage_app() per business before any of it lands.
 *
 * What stays here is the one thing that is genuinely local: editing your own
 * name and phone.
 */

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
