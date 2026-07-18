import { Skeleton } from "@/components/ui/skeleton";

export default function AdminsLoading() {
  return (
    <div className="max-w-[820px] mx-auto">
      <div className="flex items-center justify-between gap-2.5 mb-4.5">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-11 w-36 rounded-lg" />
      </div>

      <div className="flex flex-col gap-2.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-card border border-border rounded-[14px] p-3.5 px-4 flex items-center gap-3.5 flex-wrap">
            <Skeleton className="w-[42px] h-[42px] rounded-full flex-none" />
            <Skeleton className="h-4 w-32 flex-1 basis-[150px]" />
            <Skeleton className="h-6 w-20 rounded-full flex-none" />
            <Skeleton className="h-6 w-16 rounded-full flex-none" />
            <div className="flex gap-1.5 flex-none">
              <Skeleton className="h-[34px] w-24 rounded-[9px]" />
              <Skeleton className="h-[34px] w-20 rounded-[9px]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
