import { redirect } from "next/navigation";
import { cleanRouteParam } from "@/lib/route-param";
import { SessionDetail } from "@/components/session/SessionDetail";
import { getSessionDetail } from "@/lib/data/sessions";
import { getAllTables } from "@/lib/data/tables";
import { getMenu } from "@/lib/data/menu";
import { getSettings } from "@/lib/data/settings";
import { getPointRule, getPricingTiers } from "@/lib/data/pricing";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  // See cleanRouteParam: behind the hub's rewrite the RSC payload suffix
  // survives into the parameter, so this arrives as "<uuid>.rsc".
  const { id: rawId } = await params;
  const id = cleanRouteParam(rawId);

  const [session, tables, { categories, items }, settings, tiers, pointRule] = await Promise.all([
    getSessionDetail(id),
    getAllTables(),
    getMenu(),
    getSettings(),
    getPricingTiers(),
    getPointRule(),
  ]);

  // Three different failures all used to bounce to /dashboard identically.
  // Say which one fired - the logs are the only way to tell them apart once
  // this is running behind the hub.
  if (!session) {
    console.warn("[billiards] session page: no session visible for", id);
    redirect("/dashboard");
  }
  if (session.status !== "active") {
    console.warn("[billiards] session page:", id, "has status", session.status);
    redirect("/dashboard");
  }

  const table = tables.find((t) => t.id === session.table_id);
  if (!table) {
    console.warn(
      "[billiards] session page: table",
      session.table_id,
      "not among",
      tables.length,
      "tables"
    );
    redirect("/dashboard");
  }

  return (
    <SessionDetail
      session={session}
      tableName={table.name}
      categories={categories}
      items={items}
      settings={settings}
      tiers={tiers}
      pointRule={pointRule.ok ? pointRule.rule : null}
      pointsReady={pointRule.ok && "customer_id" in session}
    />
  );
}
