import { Skeleton } from "@/components/ui/skeleton";

export default function MenuLoading() {
  return (
    <div className="max-w-[900px] mx-auto">
      <div className="flex flex-wrap gap-2.5 items-center mb-4.5">
        <div className="flex gap-2 flex-wrap flex-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-20 rounded-full" />
          ))}
        </div>
        <Skeleton className="h-11 w-32 rounded-lg" />
      </div>

      <div className="flex flex-col gap-2.5">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="bg-card border border-border rounded-[14px] p-3.5 px-4 flex items-center gap-3.5 flex-wrap">
            <div className="flex-1 basis-40 min-w-0 flex flex-col gap-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-24" />
            </div>
            <Skeleton className="h-8 w-[90px] flex-none" />
            <Skeleton className="h-8 w-[100px] flex-none rounded-full" />
            <div className="flex gap-1.5 flex-none">
              <Skeleton className="w-[34px] h-[34px] rounded-[9px]" />
              <Skeleton className="w-[34px] h-[34px] rounded-[9px]" />
              <Skeleton className="w-[80px] h-[34px] rounded-[9px]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
