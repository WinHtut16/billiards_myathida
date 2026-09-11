import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { getCurrentAdmin } from "@/lib/data/admin";
import { isSuperadmin } from "@/lib/auth/guards";
import { getSettings } from "@/lib/data/settings";

export default async function AppGroupLayout({ children }: { children: React.ReactNode }) {
  const [admin, settings, superadmin] = await Promise.all([
    getCurrentAdmin(),
    getSettings(),
    isSuperadmin(),
  ]);

  // The proxy already gates unauthenticated users; this covers the edge
  // case of a valid Supabase Auth session with no matching admins row
  // (e.g. account disabled or removed after the cookie was issued).
  if (!admin || !admin.is_active) {
    redirect("/admin/apps");
  }

  return (
    // admin.role is the local mirror of the grant, not the grant itself. The
    // whole superadmin half of the navigation hangs off this prop, so it has
    // to come from the same place the RLS policies read: public.app_access,
    // via billiards.is_superadmin().
    <AppShell
      fullName={admin.full_name}
      role={superadmin ? "superadmin" : "admin"}
      businessName={settings.business_name}
    >
      {children}
    </AppShell>
  );
}
