/**
 * Strip Next's RSC payload suffix from a dynamic route parameter.
 *
 * When the client router navigates to a dynamic route it fetches the React
 * Server Component payload from `<path>.rsc`. Normally the suffix is stripped
 * before routing, but behind the hub's rewrite it survives, so `[id]` captures
 * "6d480ba3-...-5be4ba7d2dc2.rsc" and Postgres rejects it:
 *
 *     22P02 invalid input syntax for type uuid
 *
 * The symptom is that opening a session shows nothing and bounces back to the
 * dashboard, while every static page navigates fine - only dynamic routes carry
 * a parameter for the suffix to land in.
 *
 * The response format is driven by the `rsc` request header, not the path, so
 * cleaning the parameter is enough: the payload is still returned as RSC, just
 * for the right record.
 *
 * If more dynamic routes appear here and stripping this per-parameter gets
 * unwieldy, the shared place to do it once would be a proxy.ts with a
 * NextResponse.rewrite — this zone doesn't have one (see git history: it was
 * exported under a misspelled config key and never actually ran; removed
 * 2026-09-18 rather than fixed, since nothing it did wasn't already covered
 * by the hub's gate, this layout's own redirect, and RLS). Today it's only
 * done per-parameter because /session/[id] is the zone's only dynamic route,
 * so the blast radius of getting it wrong is one page.
 */
export function cleanRouteParam(value: string): string {
  return value.endsWith(".rsc") ? value.slice(0, -".rsc".length) : value;
}
