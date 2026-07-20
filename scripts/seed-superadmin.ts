/**
 * One-time bootstrap: creates a superadmin account.
 *
 * Usage:
 *   npm run seed:superadmin -- --email=you@example.com --name="Your Name"
 *   npm run seed:superadmin -- --email=you@example.com --name="Your Name" --password="Some@Pass1"
 *
 * Requires .env.local to have NEXT_PUBLIC_SUPABASE_URL and
 * SUPABASE_SERVICE_ROLE_KEY set (Project Settings > API in Supabase).
 * Safe to re-run: if the auth user already exists, it just ensures the
 * matching `admins` row is a superadmin.
 */
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

config({ path: ".env.local" });

function readArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const arg = process.argv.find((a) => a.startsWith(prefix));
  return arg?.slice(prefix.length);
}

async function main() {
  const email = readArg("email");
  const name = readArg("name") ?? "Superadmin";

  if (!email) {
    console.error('Usage: npm run seed:superadmin -- --email=you@example.com --name="Your Name"');
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in the environment.");
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const tempPassword = readArg("password") ?? randomBytes(9).toString("base64url");

  const { data: existingUsers } = await supabase.auth.admin.listUsers();
  let userId = existingUsers?.users.find((u) => u.email === email)?.id;

  if (!userId) {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
    });
    if (error || !data.user) {
      console.error("Failed to create auth user:", error?.message);
      process.exit(1);
    }
    userId = data.user.id;
    console.log(`Created auth user ${email}`);
    console.log(`Temporary password: ${tempPassword}`);
    console.log("Share this with the superadmin securely — they should change it on first login.");
  } else {
    console.log(`Auth user ${email} already exists — reusing it.`);
  }

  const { error: upsertError } = await supabase.from("admins").upsert({
    id: userId,
    full_name: name,
    role: "superadmin",
    is_active: true,
  });

  if (upsertError) {
    console.error("Failed to upsert admins row:", upsertError.message);
    process.exit(1);
  }

  console.log(`${email} is now a superadmin.`);
}

main();
