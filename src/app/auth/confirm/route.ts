import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Recovery-link landing spot: a Route Handler, not the /reset-password page
// itself, because only a Route Handler (or Server Action) is allowed to set
// cookies — exchanging the code during a Server Component render silently
// drops the resulting session cookie (see src/lib/supabase/server.ts).
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) redirect("/reset-password");
  }

  redirect("/reset-password?error=invalid_link");
}
