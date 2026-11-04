import { redirect } from "next/navigation";
import { AdminsPage } from "@/components/admins/AdminsPage";
import { getAdmins } from "@/lib/data/admins";
import { isSuperadmin } from "@/lib/auth/guards";

/**
 * Superadmin only, matching the other superadmin screens (export,
 * reports/manage-history) — and same as those, the route enforces it again
 * rather than relying on the nav hiding the link. This used to also be
 * enforced by this zone's proxy (SUPERADMIN_ONLY_PATHS); that proxy was never
 * actually registered (see AGENTS.md) and has been removed, so this check is
 * now the only one. `isSuperadmin()` is React `cache()`-memoized; the layout
 * reads rank through `getMe()` instead, so this costs one extra RPC on this
 * superadmin-only page.
 */
export default async function Admins() {
  if (!(await isSuperadmin())) redirect("/dashboard");
  const admins = await getAdmins();
  return <AdminsPage admins={admins} />;
}
