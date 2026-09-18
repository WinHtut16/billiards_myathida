# Supabase blocked at the network level — runbook

Paste this whole file into a fresh Claude Code or Cowork session working on a
Supabase + Vercel project, and it has everything needed to diagnose and fix the
problem end to end. Proven on a production Next.js app serving Myanmar, Aug 2026.

The same content is packaged as an installable skill (`supabase-network-block.skill`),
which additionally bundles two larger ready-made files referenced below:
a browser diagnostic page and a Playwright verifier.

---


# Supabase blocked at the network level

## The one idea that matters

**Who opens the connection decides whether it is blocked.**

A Supabase app makes two completely different kinds of call:

| Caller | Path | Blockable by a user's ISP |
|---|---|---|
| Server (route handler, server component, middleware, edge function) | your host → `*.supabase.co` | **No** |
| Browser (`createBrowserClient`, `supabase-js` in a component) | user's ISP → `*.supabase.co` | **Yes** |

When a country blocks `supabase.co`, only the second kind breaks. That produces a distinctive and very confusing picture: server-rendered pages load, `/api/*` routes work, the admin panel looks healthy, records appear in the database — but login, signup and client-side data fetching fail for *some* users and work perfectly for you.

The fix is not to change database, add retries, or increase timeouts. It is to **stop the browser from ever naming `supabase.co`** by routing its Supabase traffic through the app's own origin. The database, the project, the keys, the schema all stay exactly as they are.

## Does this actually apply?

Strong signals:

- Failures track the **network**, not the account. Same login works on WiFi, fails on mobile data, or vice versa.
- Different users on different operators get different results with identical builds.
- Server-side things work; browser-side things don't.
- Someone says "I need a VPN for it to work".
- Signup takes 20–30s and then reports the phone/email is already registered — while the account *was* created. (That is a lost response on a client-side retry, and it means at least one required round trip is dying.)
- Local dev and CI are perfectly green.

Weak or misleading signals — do not diagnose from these alone: intermittent 500s, Supabase status page (it will say all-clear, because Supabase genuinely is fine), or your own testing from an unaffected country.

Blocking is common enough to expect: Supabase was blocked in India in Feb 2026, and is filtered by several Myanmar operators. Assume any provider can land on a blocklist.

## Before touching code: two pre-flight checks

These take two minutes and both have burned real hours.

**1. Confirm which deployment users actually hit.** List the host's projects and check which git branch each treats as production. Repos commonly end up with two projects, or a production branch that isn't the one being pushed. A stale-but-working duplicate deployment is worse than a broken one — it produces confident, wrong conclusions. Confirm the hostname and the live build's commit before trusting any test.

**2. Confirm the server can reach Supabase.** If server → Supabase is also failing, this skill is the wrong tool; that is an outage, credentials, or a paused project.

## Step 1 — Measure it, do not assume it

Do not apply the fix blind. You need one report from a real user on the affected network, because the fix is worth deploying only if the failure signature matches, and because the same page proves the fix works before real traffic depends on it.

Copy from this skill:

- `assets/net-check-page.tsx` → a route with no auth and no dependencies, e.g. `app/net-check/page.tsx`
- `assets/net-check-route.ts` → `app/api/net-check/route.ts`

Then exclude `net-check` from auth middleware, or the page will sit behind the very `getUser()` call that is timing out.

The page runs five probes, three rounds each, from the user's own browser: the app itself, Supabase auth direct, Supabase REST direct, the Realtime WebSocket, and the `/sb` proxy path (step 2 — add the rewrite before sending anyone the link, so the same test proves the cure). It asks which operator they are on and produces one block of text to copy back.

**Read the timings, not just pass/fail.** They identify the mechanism:

| Failure timing | Meaning |
|---|---|
| < 300 ms | Connection actively refused — DNS `NXDOMAIN` or TCP reset. A blocklist. |
| ~4000 ms, repeating to within a few ms | DNS query black-holed; that is a resolver timeout. Also a blocklist. |
| 10–30 s, variable | Genuine congestion or packet loss — a different problem, and this fix may not help. |

A real result looks like this (one handset, two networks, 74 seconds apart):

```
Ooredoo mobile   auth BLOCKED 254/180/629ms   rest BLOCKED 170/139/465ms
                 ws   BLOCKED  76/ 57/520ms   /sb       OK 236/265/233ms
Same phone, WiFi every probe OK
```

If `/sb` is green while direct Supabase is not, the diagnosis is confirmed **and** the fix is proven on the affected network. That is the moment to proceed.

## Step 2 — Route browser traffic through your own origin

Add a same-origin passthrough. On Next.js, in `next.config.js`:

```js
const supabaseOrigin = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/+$/, '')

async rewrites() {
  if (!supabaseOrigin) return []
  return [{ source: '/sb/:path*', destination: `${supabaseOrigin}/:path*` }]
}
```

Rewrites are baked into the routing table at build time, so the env var must exist at build. Strip trailing slashes or you get `//` and 404s.

**Exclude `/sb` from auth middleware.** Otherwise every Supabase call from every user drags a `getUser()` round trip behind it and has its cookies rewritten. In a Next.js matcher, add `sb/` to the negative lookahead alongside `api/`.

Other hosts: Netlify uses a `[[redirects]]` rule with `status = 200`. Cloudflare Pages/Workers can proxy in a Worker — and unlike Vercel it *can* forward WebSockets, which is worth knowing for step 4.

## Step 3 — Point the browser client at it, and pin the cookie name

This is the step with the trap in it. Read the whole step before writing code.

Copy `assets/supabase-config.ts` and `assets/supabase-client.ts` as your starting point. The shape:

- **Browser** → `window.location.origin + '/sb'`. Origin-relative, so preview deployments and any custom domain added later work with no reconfiguration.
- **Server, middleware, service-role client** → the real `https://<ref>.supabase.co`. They are not affected by the block and have no reason to take an extra hop.

**The trap:** `supabase-js` derives its session cookie name from whatever URL you hand it —

```js
const defaultStorageKey = `sb-${baseUrl.hostname.split(".")[0]}-auth-token`
```

Change the browser's URL and it starts writing `sb-<your-app>-auth-token` while middleware keeps reading `sb-<project-ref>-auth-token`. Nothing errors. Every user simply appears permanently logged out, including existing ones. No test in a fresh browser catches it.

So pin the name explicitly on **both** sides, derived from the real project URL so it matches what is already in users' browsers:

```ts
export const SUPABASE_AUTH_COOKIE_NAME = `sb-${projectRef(SUPABASE_URL)}-auth-token`
// browser: createBrowserClient(browserUrl, key, { cookieOptions: { name: SUPABASE_AUTH_COOKIE_NAME }, ... })
// server:  createServerClient(SUPABASE_URL, key, { cookieOptions: { name: SUPABASE_AUTH_COOKIE_NAME }, ... })
```

Getting this right means existing sessions survive the deploy. Getting it wrong logs out the entire user base at once.

## Step 4 — Deal with Realtime

Vercel does not upgrade WebSocket connections across a rewrite, so Realtime cannot follow REST through `/sb`. And on a filtering network the direct WebSocket is refused anyway. Either way it stops arriving for the affected users.

Audit every `.channel(...)` call before changing anything. In practice most are already belt-and-braces — a subscription *plus* an interval or a focus listener — and those degrade on their own. Only the ones where the subscription is the sole refresh mechanism need work. Convert those to polling on an interval, gated on `document.visibilityState === 'visible'` so you are not spending users' mobile data on background tabs, plus a refresh when the tab regains focus.

Set expectations explicitly: a 15-second refresh that always works beats an instant one that a large share of users never receive.

If you leave `.channel()` calls in place, pass `realtime: { reconnectAfterMs: () => 60_000 }` on the client. The default backoff settles at a retry every 10s, which is pure waste for a connection that cannot succeed.

See `references/realtime.md` for the audit checklist and a generic polling hook.

## Step 5 — Prove it in a real browser before anyone else tests

`/net-check` proves the path is open. It does **not** prove the app uses it — the URL is chosen at runtime, so only a real browser loading the real bundle can confirm that. One leftover direct call is enough to keep users broken while every other check looks green.

Copy `assets/verify-supabase-proxy.mjs` into `scripts/` and run:

```bash
npx playwright install chromium
node scripts/verify-supabase-proxy.mjs https://your-app.example.com
```

It loads the public pages, records every HTTP request and WebSocket, makes one deliberately-failing login attempt, and asserts: zero requests to `*.supabase.co`, the auth call went to `<origin>/sb/auth/v1/token`, and Supabase answered **HTTP 400**. The 400 is the pass condition — "invalid credentials" proves the request reached Supabase and came back. A 404 means the rewrite is missing from that build. It creates no data, so it is safe against production. Exit code 0 on success, so it can go into CI as a permanent guard.

Adjust the form selectors at the top if the login page differs.

## Step 6 — Roll out

Order matters. Verify from an unaffected network first (step 5), then have someone on a **confirmed-blocked** network do a real signup and login, and only then tell the client. The client's confidence is the scarce resource; do not spend it on an unrehearsed test.

Watch for, in the first day:

- **Unexpected logouts** — the cookie pin from step 3. Highest-severity, one-line fix.
- **429s under load** — auth now reaches Supabase from your host's egress IPs rather than each user's, and Supabase rate-limits auth per IP. Keeping signup/login inside your own API routes reduces the exposure.
- **Bandwidth** — Supabase REST now flows through your host. Trivial for small apps; check the plan for large ones.

## Things not to do

- **Do not migrate to another database.** Weeks of work, an auth rewrite, and the same exposure: any provider's hostname can be blocked tomorrow. The durable property is that the only hostname users' browsers contact is one you control — which then makes the database underneath a free choice, not a forced one.
- **Do not buy Supabase's custom-domain add-on to solve this.** It is a paid add-on on top of a paid plan, per project. The rewrite costs nothing.
- **Do not tell users to use a VPN.** Several countries restrict them; it is not a fix.
- **Do not add more retries or longer timeouts.** A refused connection does not become a successful one. Retries do make the *failure message* honest, which is worth doing, but they are not the repair.
- **Do not conclude anything from testing outside the affected region.**

## Hardening for the next one

Once the browser only talks to your own origin, keep it that way: the verifier script in CI fails the build if any direct call reappears. That single check is what stops this regressing three months from now when someone adds a new client-side query.

`references/evidence.md` has the measured data, the library source references behind the cookie claim, and background on regional blocking — useful if you need to convince someone this is a network problem rather than a bug.

---

# Appendix A — ready-to-use templates

## lib/supabase/config.ts

```ts
/**
 * TEMPLATE — one place that decides which Supabase hostname each runtime talks to.
 * Drop in at lib/supabase/config.ts (adjust the import path in client.ts to match).
 *
 * Two URLs are in play, and mixing them up silently breaks sessions:
 *
 *   SUPABASE_URL           The real project, https://<ref>.supabase.co.
 *                          Used by everything executing on the server — server
 *                          components, route handlers, middleware, the service
 *                          client. Server -> Supabase never crosses a user's ISP,
 *                          so network filtering cannot touch it.
 *
 *   browserSupabaseUrl()   The same-origin passthrough, https://<app>/sb,
 *                          rewritten to Supabase in next.config.js. Browser only.
 *
 * Why the browser needs its own URL: some ISPs reject connections to
 * *.supabase.co outright — typically failing in under 300ms (DNS NXDOMAIN or TCP
 * reset) or hanging ~4s (DNS black-hole). Requests to /sb are indistinguishable
 * on the wire from any other request to this app, so there is no supabase.co
 * hostname left for a filter to match. See references/evidence.md for measurements.
 */

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

/** Must stay in sync with the rewrite source in next.config.js. */
export const SUPABASE_PROXY_PATH = '/sb'

/**
 * supabase-js derives its session cookie as `sb-${hostname.split('.')[0]}-auth-token`
 * from whatever URL it was handed (SupabaseClient constructor, `defaultStorageKey`).
 *
 * Because the browser is now handed a different URL than the server, that default
 * would produce two different cookie names — the browser writing one, middleware
 * reading the other, every visitor permanently logged out, with nothing logged and
 * no error. Both sides pin this instead, derived from the REAL project URL so it
 * matches the cookie already sitting in existing users' browsers.
 *
 * Changing this value logs out every user exactly once. Do not "tidy" it.
 */
function projectRef(url: string): string {
  try {
    return new URL(url).hostname.split('.')[0]
  } catch {
    // Malformed/missing env var: fall back to a constant so both sides still agree.
    return 'supabase'
  }
}

export const SUPABASE_AUTH_COOKIE_NAME = `sb-${projectRef(SUPABASE_URL)}-auth-token`

export function browserSupabaseUrl(): string {
  // Server-side render of a client component: no window, and no reason to take the
  // extra hop. Origin-relative keeps this correct on preview deployments and on any
  // custom domain added later, with nothing to reconfigure.
  if (typeof window === 'undefined') return SUPABASE_URL
  return `${window.location.origin}${SUPABASE_PROXY_PATH}`
}
```

## lib/supabase/client.ts

```ts
/**
 * TEMPLATE — browser Supabase client, routed through the same-origin proxy.
 * Drop in at lib/supabase/client.ts.
 *
 * The server-side counterparts (lib/supabase/server.ts, middleware.ts) keep using
 * SUPABASE_URL directly, but MUST pass the same cookieOptions.name — see config.ts.
 */

import { createBrowserClient } from '@supabase/ssr'
import {
  SUPABASE_ANON_KEY,
  SUPABASE_AUTH_COOKIE_NAME,
  browserSupabaseUrl,
} from '@/lib/supabase/config'

/**
 * Realtime cannot follow REST through the proxy: Vercel does not upgrade WebSocket
 * connections across a rewrite. Channels opened from the browser will fail to
 * connect. Make sure every consumer refreshes on an interval or on tab focus
 * (see references/realtime.md) — then this is harmless, and capping the retry
 * keeps a doomed reconnect loop off users' mobile data.
 */
const REALTIME_RETRY_MS = 60_000

export function createClient() {
  return createBrowserClient(browserSupabaseUrl(), SUPABASE_ANON_KEY, {
    cookieOptions: { name: SUPABASE_AUTH_COOKIE_NAME },
    realtime: { reconnectAfterMs: () => REALTIME_RETRY_MS },
  })
}
```

> The browser diagnostic page (`app/net-check/page.tsx`, ~420 lines) and the
> Playwright verifier (`scripts/verify-supabase-proxy.mjs`) are bundled in the
> `.skill` package. If you only have this markdown file, build them from the
> specifications in Step 1 and Step 5 above — both are described precisely enough
> to reproduce.

---

# Appendix B — Realtime


## Why Realtime is a special case

Supabase Realtime is a WebSocket to `wss://<ref>.supabase.co/realtime/v1/websocket`. Two independent problems hit it:

1. **Filtering networks refuse it.** Measured on Ooredoo mobile in Myanmar: `connection refused` in 28–106 ms, three attempts in a row, while the same handset on an unfiltered WiFi connected in ~260 ms. It was already not working for those users.
2. **It cannot follow REST through the proxy.** Vercel does not upgrade WebSocket connections across a rewrite ([next.js#23147](https://github.com/vercel/next.js/issues/23147)). Point the client at `/sb` and the derived Realtime URL becomes `wss://<your-app>/sb/realtime/v1/websocket`, which never upgrades.

Cloudflare Workers *can* proxy WebSockets, so if a project is already on Cloudflare, proxying Realtime is possible. On Vercel it is not.

## Audit before you change anything

Find every subscription:

```bash
grep -rn "\.channel(\|removeChannel" app components hooks contexts lib --include=*.ts --include=*.tsx
```

For each hit, answer one question: **if this subscription never fires, does anything else refresh this data?**

Well-built codebases often already have the answer. In the futsal project, 9 components subscribed to Realtime and 7 of them already had an interval or a `visibilitychange` → `router.refresh()` fallback, because they had been written defensively. Only 2 depended on the subscription alone. Sort them:

| Category | Action |
|---|---|
| Has `setInterval` refetch | Nothing to do — it already degrades correctly |
| Has `visibilitychange` / focus refresh | Nothing to do |
| Subscription is the only refresh | **Convert to polling** |

Do not rewrite the ones that already work. The diff you ship to a live client system should be as small as the problem allows.

## Generic polling hook

```ts
'use client'

import { useEffect, useRef } from 'react'

/**
 * Replaces a Realtime subscription with a poll.
 *
 * Gated on visibility because the alternative is spending users' mobile data
 * refreshing a tab nobody is looking at — and on the networks this exists for,
 * that data is expensive.
 */
export function usePollingRefresh(
  key: string | null,
  onRefresh: (key: string) => void,
  intervalMs = 15_000
): void {
  const onRefreshRef = useRef(onRefresh)
  useEffect(() => {
    onRefreshRef.current = onRefresh
  })

  useEffect(() => {
    if (!key) return

    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      onRefreshRef.current(key)
    }

    // Immediately: the data on screen may have been rendered minutes ago, and
    // waiting a full interval shows stale state at exactly the wrong moment.
    refresh()

    const timer = setInterval(refresh, intervalMs)
    const onVisibilityChange = () => refresh()

    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('focus', refresh)

    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('focus', refresh)
    }
  }, [key, intervalMs])
}
```

For a server-component page, `router.refresh()` on the same schedule works and needs no new endpoint.

## Choosing what to poll

Poll the narrowest thing that matters. A calendar showing 30 days does not need 30 requests every interval — poll the selected day, the one the user is about to act on. Correctness of concurrent writes should be enforced by database constraints anyway, not by how fresh the UI happens to be; if a booking or claim can be double-taken, fix that in Postgres, not in the refresh interval.

Suggested intervals: 15s for something being actively chosen, 20–30s for badges and counters, `router.refresh()` on focus for everything else.

## If you keep the channels

Leaving `.channel()` calls in place is fine — they simply never connect. But cap the retry cost:

```ts
createBrowserClient(url, key, {
  realtime: { reconnectAfterMs: () => 60_000 },
})
```

The default backoff settles at one attempt every 10 seconds, forever, per session. At one a minute the code path stays alive at negligible cost, which matters if the app might later move to a host that can proxy WebSockets.

---

# Appendix C — Evidence and background


Material for convincing a client, a colleague, or yourself that a given failure is network blocking rather than an application bug.

## Measured data (Myanmar, 22 Aug 2026)

All from `/net-check`, VPN off, on a production Next.js + Supabase app hosted on Vercel `sin1`.

**Tester 1 — one Samsung handset, two networks, 74 seconds apart**

| Probe | Ooredoo mobile | Same phone on WiFi |
|---|---|---|
| App itself (Vercel) | OK 210 / 226 / 1128 ms | OK |
| Supabase auth, direct | **BLOCKED** 180 / 254 / 629 ms | OK 295–458 ms |
| Supabase REST, direct | **BLOCKED** 139 / 170 / 465 ms | OK 132–172 ms |
| Realtime WebSocket | **BLOCKED** 57 / 76 / 520 ms | OK 244–289 ms |
| Through `/sb` proxy | **OK 233 / 236 / 265 ms** | OK |

**Tester 2 — a second handset, both of whose networks were blocked**

| Probe | Ooredoo mobile | Their WiFi |
|---|---|---|
| App itself | OK 238–311 ms | OK 671–1123 ms |
| Supabase auth, direct | **BLOCKED** 36 / 41 / 45 ms | **ERROR** 4020 / 4022 / 4812 ms |
| Supabase REST, direct | **BLOCKED** 29 / 30 / 30 ms | **ERROR** 4015 / 4026 / 4026 ms |
| Realtime WebSocket | **BLOCKED** 28 / 34 / 35 ms | **BLOCKED** 95 / 106 / 138 ms |
| Through `/sb` proxy | **OK 175 / 212 / 217 ms** | **OK 243 / 302 / 606 ms** |

Server-side probe on every single run: `vercel->supabase: OK 119–189 ms`. Supabase itself was in perfect health throughout.

## How to read the timings

**Sub-300 ms failures are a refusal, not a slowdown.** A congested or lossy link fails *slowly* — 10, 15, 30 seconds. Failing in 29 ms means something answered immediately with "no": DNS `NXDOMAIN`, or a TCP reset. That is a blocklist.

**~4000 ms repeating to within a few milliseconds is a DNS timeout.** Tester 2's WiFi produced 4015, 4020, 4022, 4026, 4026, 4812. That consistency is a resolver giving up after its configured timeout, which means the DNS query is being black-holed rather than answered. Note that their WebSocket probe then failed in ~100 ms, because by that point the resolver had negatively cached the failure — a useful tell that the earlier delays were DNS and not the server.

**Two mechanisms, one outcome.** Operators implement blocks differently and on their own schedules. Do not expect a consistent signature across carriers, and do not conclude "WiFi is safe" from one data point — tester 2's WiFi was blocked too.

**The proxy is not slower.** 233–265 ms through `/sb` versus 295–458 ms direct-on-WiFi, because the host reaches Supabase in ~130 ms over a warm connection. There is no latency argument against this fix.

## The cookie-name claim, verified against source

`@supabase/supabase-js` `SupabaseClient` constructor:

```js
const baseUrl = validateSupabaseUrl(supabaseUrl);   // ensureTrailingSlash + new URL()
this.authUrl     = new URL("auth/v1", baseUrl);
this.realtimeUrl = new URL("realtime/v1", baseUrl); // protocol http -> ws
const defaultStorageKey = `sb-${baseUrl.hostname.split(".")[0]}-auth-token`;
```

`@supabase/ssr` `createBrowserClient` then does:

```js
auth: {
  ...(options?.cookieOptions?.name ? { storageKey: options.cookieOptions.name } : null),
  ...
}
```

Two consequences worth knowing:

1. `cookieOptions.name` is the supported way to pin the storage key. It applies to `createServerClient` identically.
2. `validateSupabaseUrl` appends a trailing slash before resolving, so passing `https://app.example.com/sb` correctly yields `https://app.example.com/sb/auth/v1`. A path-prefixed base URL is safe.

## Regional blocking background

- Supabase, [Navigating Regional Network Blocks](https://supabase.com/blog/navigating-regional-network-blocks) — the company's own account. Notes that its CDN provider cannot intervene in government-directed blocking.
- [India disrupted access to Supabase](https://www.techcrunch.com/2026/02/27/india-disrupts-access-to-popular-developer-platform-supabase-with-blocking-order/), Feb 2026, under a Section 69A order. Browser-facing apps broke; server-side integrations kept working — the same shape as the Myanmar case.
- [Human Rights Myanmar — The Great Firewall of Myanmar](https://humanrightsmyanmar.org/the-great-firewall-of-myanmar/) — how filtering is implemented per-operator, which is why results differ between carriers.
- Myanmar's 2025 cybersecurity law restricts VPN use, so "just use a VPN" is not a workable answer for end users.

## Explaining it to a non-technical client

> Nothing is wrong with the system or the data — accounts have been created correctly the whole time. Some networks in the country recently started blocking the service that stores them, so the app couldn't always confirm the signup back to the customer. The repair routes that traffic through the website itself. It costs nothing and changes nothing about how anyone uses the app.
