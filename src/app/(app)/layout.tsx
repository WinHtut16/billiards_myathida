import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { getMe } from "@/lib/data/me";

export default async function AppGroupLayout({ children }: { children: React.ReactNode }) {
  // 1 round trip (billiards.me()) instead of the previous 3 parallel reads —
  // see the comment on getMe() in src/lib/data/me.ts. This runs on every
  // navigation, every server-action revalidation, and every 10s
  // useAutoRefresh() poll tick, so it's the single highest-leverage query in
  // the app.
  const me = await getMe();

  // The proxy already gates unauthenticated users; this covers the edge
  // case of a valid Supabase Auth session with no matching admins row
  // (e.g. account disabled or removed after the cookie was issued).
  if (!me || !me.isActive) {
    redirect("/admin/apps");
  }

  return (
    // admins.role is the local mirror of the grant, not the grant itself. The
    // whole superadmin half of the navigation hangs off this prop, so it has
    // to come from the same place the RLS policies read: public.app_access,
    // via billiards.is_superadmin().
    <AppShell
      fullName={me.fullName}
      role={me.isSuperadmin ? "superadmin" : "admin"}
      businessName={me.businessName}
    >
      {children}
    </AppShell>
  );
}
