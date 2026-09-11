import { redirect } from "next/navigation";
import { isSuperadmin } from "@/lib/auth/guards";
import { ExportPanel } from "@/components/export/ExportPanel";

/**
 * Backup / export. Superadmin only, matching the other superadmin screens -
 * and the route enforces it again, so this redirect only decides what is SHOWN.
 */
export default async function ExportPage() {
  if (!(await isSuperadmin())) redirect("/reports");
  return <ExportPanel />;
}
