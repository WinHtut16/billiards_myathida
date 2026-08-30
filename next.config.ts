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
};

export default nextConfig;
