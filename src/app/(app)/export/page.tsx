import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/data/admin";
import { ExportPanel } from "@/components/export/ExportPanel";

/**
 * Backup / export. Superadmin only, matching the other superadmin screens -
 * and the route enforces it again, so this redirect only decides what is SHOWN.
 */
export default async function ExportPage() {
  const me = await getCurrentAdmin();
  if (me?.role !== "superadmin") redirect("/reports");
  return <ExportPanel />;
}
