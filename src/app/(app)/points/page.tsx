import { PointsTabs } from "@/components/points/PointsTabs";
import { RequestsView } from "@/components/points/RequestsView";
import { getRequests } from "@/lib/data/points";
import { isSuperadmin } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

/** Points · Requests: reward requests from customers, then resolved history. */
export default async function PointsRequestsPage() {
  const [pending, history, owner] = await Promise.all([getRequests("pending"), getRequests("history"), isSuperadmin()]);
  const failed = !pending.ok ? pending.message : !history.ok ? history.message : null;
  return (
    <div className="max-w-[960px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <PointsTabs />
      {failed || !pending.ok || !history.ok ? (
        <div className="bg-card border border-border rounded-[14px] p-5 text-[13px] text-destructive">{failed}</div>
      ) : (
        <RequestsView pending={pending.data} history={history.data} isOwner={owner} />
      )}
    </div>
  );
}
