import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/forgot-password", "/reset-password", "/auth/confirm"];
// A recovery-link click leaves the admin with a genuine (if short-lived)
// session by the time they land on /reset-password — unlike /login and
// /forgot-password, an authenticated visitor there must NOT get bounced to
// /dashboard, or they'd never get to set their new password.
const PUBLIC_EVEN_WHEN_AUTHED = ["/reset-password", "/auth/confirm"];
const SUPERADMIN_ONLY_PATHS = ["/admins", "/settings"];

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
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
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && isPublic && !PUBLIC_EVEN_WHEN_AUTHED.some((p) => path.startsWith(p))) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  if (user && SUPERADMIN_ONLY_PATHS.some((p) => path.startsWith(p))) {
    const { data: admin } = await supabase
      .from("admins")
      .select("role")
      .eq("id", user.id)
      .single();

    if (admin?.role !== "superadmin") {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  }

  return response;
}
