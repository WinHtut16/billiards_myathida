import { SettingsPage } from "@/components/settings/SettingsPage";
import { getSettings } from "@/lib/data/settings";
import { getAllTables } from "@/lib/data/tables";

export default async function Settings() {
  const [settings, tables] = await Promise.all([getSettings(), getAllTables()]);
  return <SettingsPage settings={settings} tables={tables} />;
}
