import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div className="max-w-[1120px] mx-auto">
      <div className="flex flex-wrap gap-3 items-center mb-5">
        <Skeleton className="h-[52px] w-[110px] rounded-xl" />
        <Skeleton className="h-[52px] w-[100px] rounded-xl" />
        <div className="flex-1" />
        <Skeleton className="h-[52px] w-[180px] rounded-xl" />
      </div>

      <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(258px, 1fr))" }}>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="border border-border rounded-2xl bg-card p-[18px] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-6 w-16 rounded-full" />
            </div>
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-11 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}
