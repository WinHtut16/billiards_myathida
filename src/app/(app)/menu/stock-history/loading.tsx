import { Skeleton } from "@/components/ui/skeleton";

export default function StockHistoryLoading() {
  return (
    <div className="max-w-[900px] mx-auto">
      <div className="flex items-center gap-2.5 mb-4.5">
        <Skeleton className="h-[38px] w-[38px] rounded-[10px]" />
        <Skeleton className="h-5 w-40 flex-1" />
      </div>
      <div className="flex gap-2.5 mb-3.5">
        <Skeleton className="h-9 w-40 rounded-[10px]" />
        <Skeleton className="h-9 w-36 rounded-[10px]" />
      </div>
      <div className="bg-card border border-border rounded-[14px] p-1">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="p-3.5 px-4 border-b border-border last:border-b-0">
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
