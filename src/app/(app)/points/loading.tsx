import { Skeleton } from "@/components/ui/skeleton";

export default function PointsLoading() {
  return (
    <div className="max-w-[960px] mx-auto">
      <div className="flex gap-1 rounded-xl bg-muted p-1 w-fit mb-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-24 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-4 w-44 mb-2.5" />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="bg-card border border-border rounded-[14px] p-4 flex flex-col gap-3">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-10 w-full rounded-lg" />
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
        ))}
      </div>
      <div className="bg-card border border-border rounded-[14px] overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5 border-b border-border last:border-0">
            <Skeleton className="w-9 h-9 rounded-lg flex-none" />
            <div className="flex-1 flex flex-col gap-1.5">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
