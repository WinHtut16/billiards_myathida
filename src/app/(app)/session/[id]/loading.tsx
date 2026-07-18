import { Skeleton } from "@/components/ui/skeleton";

export default function SessionLoading() {
  return (
    <div className="max-w-[1080px] mx-auto">
      <div className="flex flex-wrap gap-4 items-start">
        <div className="flex-1 basis-[380px] min-w-0 flex flex-col gap-4">
          <Skeleton className="rounded-2xl h-[150px] w-full" />

          <div className="bg-card border border-border rounded-2xl p-4.5">
            <Skeleton className="h-4 w-24 mb-3.5" />
            <div className="flex gap-2 flex-wrap mb-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-9 w-20 rounded-full" />
              ))}
            </div>
            <div className="grid gap-2.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-[86px] w-full rounded-xl" />
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 basis-[320px] min-w-0 bg-card border border-border rounded-2xl p-4.5">
          <Skeleton className="h-4 w-28 mb-3.5" />
          <div className="flex flex-col gap-2.5 mb-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
          <Skeleton className="h-16 w-full mb-4" />
          <Skeleton className="h-12 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}
