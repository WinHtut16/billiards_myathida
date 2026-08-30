import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * This app is a Next.js zone behind the shared MyaThida admin portal, not a
   * site of its own. The hub (the futsal app) rewrites /admin/billiards/* here,
   * so the browser only ever talks to the hub's origin — which is the whole
   * trick: one origin means one session cookie covers all three businesses
   * without anyone buying a domain.
   *
   * basePath makes every route, link and _next asset live under that prefix.
   * Do not add assetPrefix as well: with basePath set, Next already serves
   * static files from /admin/billiards/_next/..., and a second prefix would
   * double it.
   *
   * Running this app standalone (npm run dev) therefore serves
   * http://localhost:3000/admin/billiards, not /.
   */
  basePath: "/admin/billiards",

  /**
   * Do not emit trailing-slash redirects.
   *
   * Behind the hub's rewrite, a 308 issued here is returned to the browser as
   * if the hub had sent it, pointing at a path the hub then rewrites back to
   * this app - a loop the browser ends with ERR_TOO_MANY_REDIRECTS. The proxy
   * in front decides canonical URLs; this app should not have an opinion.
   */
  skipTrailingSlashRedirect: true,

  /**
   * Let Server Actions run behind the hub's rewrite.
   *
   * A Server Action is a POST back to the page that invoked it, and Next
   * compares the Origin header to Host / X-Forwarded-Host as CSRF protection,
   * aborting when they differ. Behind the rewrite they always differ: the
   * browser's Origin is the hub, while this deployment sees its own Netlify
   * host. Reading pages is unaffected, so the symptom is oddly specific -
   * every screen loads and navigates fine, then the first mutation (opening a
   * table) fails with "A server error occurred".
   *
   * These are the origins a browser can legitimately be on when it calls an
   * action here. ADD TO THIS LIST if the hub ever moves to another domain, or
   * every write in the POS breaks while every read keeps working.
   *
   * ZONE_SELF_HOST optionally adds this deployment's own hostname, for hitting
   * it directly while debugging. It is read at build time, so it belongs in the
   * hosting project's environment variables, not .env.local.
   */
  experimental: {
    serverActions: {
      allowedOrigins: [
        "myathida-futsal.vercel.app", // the hub - how every staff member arrives
        ...(process.env.ZONE_SELF_HOST ? [process.env.ZONE_SELF_HOST] : []),
      ],
    },
  },
};

export default nextConfig;
