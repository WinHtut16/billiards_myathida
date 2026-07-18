import { redirect } from "next/navigation";
import { SessionDetail } from "@/components/session/SessionDetail";
import { getSessionDetail } from "@/lib/data/sessions";
import { getAllTables } from "@/lib/data/tables";
import { getMenu } from "@/lib/data/menu";
import { getSettings } from "@/lib/data/settings";

export default async function SessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [session, tables, { categories, items }, settings] = await Promise.all([
    getSessionDetail(id),
    getAllTables(),
    getMenu(),
    getSettings(),
  ]);

  if (!session || session.status !== "active") {
    redirect("/dashboard");
  }

  const table = tables.find((t) => t.id === session.table_id);
  if (!table) redirect("/dashboard");

  return (
    <SessionDetail
      session={session}
      tableName={table.name}
      categories={categories}
      items={items}
      settings={settings}
    />
  );
}
