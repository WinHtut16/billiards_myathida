import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Zone-side auth guard.
 *
 * This app no longer owns a login. It is a zone behind the shared portal, so
 * the hub authenticates once for all three businesses and rewrites requests
 * here. The hub's own middleware already refuses anonymous traffic to
 * /admin/*, so in practice nothing unauthenticated reaches this file — the
 * checks below are defence in depth, for the case where someone reaches the
 * zone's own deployment URL directly.
 *
 * Two things behave differently from a standalone app:
 *
 *   * request.nextUrl.pathname has the basePath stripped, so the paths matched
 *     below stay written as "/dashboard", not "/admin/billiards/dashboard".
 *
 *   * Redirects out of this zone must be RELATIVE. NextResponse.redirect needs
 *     an absolute URL, and an absolute URL here would be built from this
 *     deployment's own hostname — bouncing the user off the hub origin and
 *     losing the session cookie with it. A bare Location header is resolved by
 *     the browser against the origin it is actually on, which is the hub.
 */

const SUPERADMIN_ONLY_PATHS = ["/admins", "/settings"];

function redirectOutOfZone(location: string) {
  return new NextResponse(null, { status: 307, headers: { Location: location } });
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      db: { schema: "billiards" },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const basePath = request.nextUrl.basePath || "/admin/billiards";

  // No session at all: the hub owns the login page.
  if (!user) {
    const next = encodeURIComponent(basePath + path + request.nextUrl.search);
    return redirectOutOfZone(`/admin/login?next=${next}`);
  }

  // Signed in, but with no grant for this business. Send them to the chooser
  // rather than the hub's futsal dashboard, which they may equally not hold.
  const { data: canUse } = await supabase.rpc("is_active_admin");
  if (canUse !== true) {
    return redirectOutOfZone("/admin/apps");
  }

  if (SUPERADMIN_ONLY_PATHS.some((p) => path.startsWith(p))) {
    // Rank is per business: a billiards superadmin passes here without being a
    // superadmin of futsal, and vice versa does not.
    const { data: isSuper } = await supabase.rpc("is_superadmin");
    if (isSuper !== true) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  }

  return response;
}
