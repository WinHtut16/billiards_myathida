import { redirect } from "next/navigation";
import { SettingsPage } from "@/components/settings/SettingsPage";
import { getSettings } from "@/lib/data/settings";
import { getAllTables } from "@/lib/data/tables";
import { isSuperadmin } from "@/lib/auth/guards";

// Superadmin only — see the comment on this same check in admins/page.tsx.
export default async function Settings() {
  if (!(await isSuperadmin())) redirect("/dashboard");
  const [settings, tables] = await Promise.all([getSettings(), getAllTables()]);
  return <SettingsPage settings={settings} tables={tables} />;
}
