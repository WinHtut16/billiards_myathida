<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# MyaThida Billiards — Admin POS

Admin-only, bilingual (Myanmar/English) POS for a billiards hall: table sessions with time-based billing, food/drink orders with stock tracking, reports, and admin management. Next.js App Router + Supabase (Postgres, Auth, RLS, Realtime), deployed on Vercel.

## Conventions to follow

- **Supabase `Database` typings** (`src/lib/types/database.ts`): domain models must be declared with `type`, not `interface` — `interface` fails the `extends Record<string, unknown>` conditional-type check used internally by `@supabase/supabase-js`'s generics and silently collapses queries to `never`. Every table also needs `Relationships: []` and `Views` must be `{}` (not `Record<string, never>`, which collapses `Tables` via intersection).
- **shadcn/ui here uses Base UI (`@base-ui/react`), not Radix.** There is no `asChild` prop — use the `render` prop instead, e.g. `<Button render={<Link href="/x" />}>`.
- **Password fields**: always use `PasswordInput` (`src/components/ui/password-input.tsx`), which adds the show/hide eye-icon toggle. Don't use a raw `Input type="password"`.
- **New authenticated routes** (`src/app/(app)/<route>/page.tsx`): add a matching `loading.tsx` in the same folder with a `Skeleton`-based fallback (`src/components/ui/skeleton.tsx`) that mirrors the real page's layout (same max-width/grid/card shapes) so navigation doesn't jank. The `(app)/layout.tsx` itself does not re-render on sibling navigation, so only the page's own data fetch needs a fallback.
- **i18n**: every user-facing string goes through the `dictionary` (`src/lib/i18n/dictionary.ts`) with both `en` and `my` entries, accessed via `useT()`/`useLang()` — never hardcode display text.
- **Billing**: `computeBill` (`src/lib/billing/computeBill.ts`) is the client-side estimate; the real, authoritative charge is computed atomically in the Postgres `checkout_session` function. Keep both in sync if the billing rule changes.
