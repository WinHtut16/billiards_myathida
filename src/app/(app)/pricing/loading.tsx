import { Skeleton } from "@/components/ui/skeleton";

export default function PricingLoading() {
  return (
    <div className="max-w-[520px] mx-auto">
      <div className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-3 w-44 mb-2" />
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
        <Skeleton className="h-4 w-28" />
        <div className="border-t border-border pt-4 flex flex-col gap-3.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
        <Skeleton className="h-12 w-full rounded-lg mt-2" />
      </div>
      {/* points rule card */}
      <div className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-3 mt-4">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-3 w-56 mb-2" />
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
        <Skeleton className="h-10 w-full rounded-lg mt-2" />
      </div>
    </div>
  );
}
