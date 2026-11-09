import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/lib/types/database";

// React request-scoped cache(): every data function and guard in this app
// calls createClient(), and without memoizing this was 7-11 separate
// supabase-js clients per request, each holding its own in-memory auth
// session. On an expired access token, each one could independently fire its
// own /auth/v1/token refresh -- multiple refreshes racing for what should be
// one. A single shared client per request collapses that to (at most) one.
// Safe to memoize: cookies() is itself request-scoped, so nothing here can
// leak between requests.
export const createClient = cache(async () => {
  const cookieStore = await cookies();

  return createServerClient<Database, "billiards">(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      // This project's tables live in the `billiards` schema of the shared
      // futsal Supabase project, not in `public`. Both .from() and .rpc() honour
      // this. The schema must ALSO be listed under Settings > API > Exposed
      // schemas in the dashboard, or every call comes back 404 with no
      // explanation.
      db: { schema: "billiards" },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // setAll called from a Server Component — safe to ignore
            // because the proxy refreshes the session on every request.
          }
        },
      },
    }
  );
});

/** Server client with the service-role key. Server-only: bypasses RLS. */
export function createServiceClient() {
  return createSupabaseClient<Database, "billiards">(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      db: { schema: "billiards" },
      auth: { autoRefreshToken: false, persistSession: false },
    }
  );
}
