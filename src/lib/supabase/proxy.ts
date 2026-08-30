import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Zone-side auth guard.
 *
 * This app has no login of its own. The hub authenticates once for all three
 * businesses and rewrites requests here, so the hub's middleware has already
 * refused anonymous traffic and checked the billiards grant before anything
 * reaches this file. These checks are defence in depth, and the guard against
 * someone hitting this deployment's own URL directly.
 *
 * TWO THINGS BITE INSIDE A ZONE, both learned the hard way:
 *
 * 1. request.nextUrl.pathname arrives with the basePath stripped, so paths are
 *    matched here as "/dashboard", not "/admin/billiards/dashboard".
 *
 * 2. EVERY redirect has to be built as an absolute URL on the PUBLIC host.
 *    A relative Location gets the basePath prepended by Next - "/admin/apps"
 *    went out as "/admin/billiards/admin/apps" and 404'd. And nextUrl.clone()
 *    carries THIS deployment's hostname, which would bounce the user off the
 *    hub origin and lose the session cookie with it. publicUrl() below reads
 *    the forwarded host so both cases land back on the hub.
 */

const SUPERADMIN_ONLY_PATHS = ["/admins", "/settings"];

/**
 * Absolute URL on the host the browser actually used.
 *
 * Behind the hub's rewrite that is the hub (x-forwarded-host); hitting this
 * deployment directly it is this deployment. Either way the redirect stays on
 * the origin the user is already on, which is the only way the session cookie
 * survives the hop.
 */
function publicUrl(request: NextRequest, path: string): string {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}${path}` : path;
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

  if (!user) {
    const next = encodeURIComponent(basePath + path + request.nextUrl.search);
    return NextResponse.redirect(publicUrl(request, `/admin/login?next=${next}`));
  }

  // Can this account use the billiards POS at all?
  //
  // The error is deliberately NOT swallowed. Discarding it made a broken RPC
  // and a genuine denial look identical from the outside - the user was bounced
  // to the chooser either way, with nothing to say which had happened.
  const { data: canUse, error: accessError } = await supabase.rpc("is_active_admin");
  if (accessError) {
    console.error(
      "[billiards] is_active_admin failed:",
      accessError.code,
      accessError.message,
      accessError.details ?? "",
      accessError.hint ?? ""
    );
    return NextResponse.redirect(publicUrl(request, "/admin/apps?error=billiards_check_failed"));
  }
  if (canUse !== true) {
    return NextResponse.redirect(publicUrl(request, "/admin/apps?error=no_billiards_access"));
  }

  if (SUPERADMIN_ONLY_PATHS.some((p) => path.startsWith(p))) {
    const { data: isSuper, error: rankError } = await supabase.rpc("is_superadmin");
    if (rankError) {
      console.error("[billiards] is_superadmin failed:", rankError.code, rankError.message);
    }
    if (isSuper !== true) {
      // Stays inside the zone, so the basePath belongs on this one.
      return NextResponse.redirect(publicUrl(request, `${basePath}/dashboard`));
    }
  }

  return response;
}
