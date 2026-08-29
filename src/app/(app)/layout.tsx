import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/AppShell";
import { getCurrentAdmin } from "@/lib/data/admin";
import { getSettings } from "@/lib/data/settings";

export default async function AppGroupLayout({ children }: { children: React.ReactNode }) {
  const [admin, settings] = await Promise.all([getCurrentAdmin(), getSettings()]);

  // The proxy already gates unauthenticated users; this covers the edge
  // case of a valid Supabase Auth session with no matching admins row
  // (e.g. account disabled or removed after the cookie was issued).
  if (!admin || !admin.is_active) {
    redirect("/admin/apps");
  }

  return (
    <AppShell fullName={admin.full_name} role={admin.role} businessName={settings.business_name}>
      {children}
    </AppShell>
  );
}
