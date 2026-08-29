"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface ActionResult {
  error?: string;
}

/**
 * Sign-in, forgot-password and set-new-password used to live here. They are
 * gone: this app is a zone behind the shared admin portal, and the hub owns the
 * one login for all three businesses. Password recovery goes through the hub's
 * /admin/forgot-password, which reaches the same Supabase project.
 */

/** Change-password from the My Account page, while already signed in. */
export async function changeOwnPassword(formData: FormData): Promise<ActionResult> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }
  if (password !== confirm) {
    return { error: "Passwords don't match." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    return { error: error.message };
  }

  return {};
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();

  // Deliberately redirects INTO this zone rather than to the hub's login.
  //
  // redirect() resolves against this app's basePath, so "/admin/login" would
  // become "/admin/billiards/admin/login". Landing on /dashboard with the
  // session already cleared means the proxy immediately bounces the browser out
  // to /admin/login with a relative Location — which is the one redirect that
  // reliably escapes the basePath. One extra hop, no path arithmetic.
  redirect("/dashboard");
}
