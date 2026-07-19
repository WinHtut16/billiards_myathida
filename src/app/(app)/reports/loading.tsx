import { Skeleton } from "@/components/ui/skeleton";

export default function ReportsLoading() {
  return (
    <div className="max-w-[1080px] mx-auto">
      <div className="flex items-center gap-2.5 mb-4.5">
        <Skeleton className="h-10 w-72 rounded-[11px]" />
        <div className="flex-1" />
        <Skeleton className="h-4 w-28" />
      </div>

      <Skeleton className="h-3 w-20 mb-2" />
      <div className="grid gap-3 mb-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="rounded-[14px] p-4 px-4.5 bg-card border border-border flex flex-col gap-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-7 w-28" />
          </div>
        ))}
      </div>

      <Skeleton className="h-3 w-24 mb-2" />
      <div className="grid gap-3 mb-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))" }}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-[14px] p-4 px-4.5 bg-card border border-border flex flex-col gap-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-6 w-24" />
          </div>
        ))}
      </div>

      <div className="bg-card border border-border rounded-[14px] p-4.5 mb-4">
        <Skeleton className="h-4 w-32 mb-3.5" />
        <Skeleton className="h-[220px] w-full" />
      </div>

      <div className="bg-card border border-border rounded-[14px] p-4.5 mb-4">
        <Skeleton className="h-4 w-24 mb-3.5" />
        <Skeleton className="h-[200px] w-full" />
      </div>

      <div className="flex flex-wrap gap-4 mb-4">
        <div className="flex-1 basis-[300px] bg-card border border-border rounded-[14px] p-4.5 flex flex-col gap-3">
          <Skeleton className="h-4 w-24 mb-1" />
          <Skeleton className="h-2.5 w-full rounded-md" />
          <Skeleton className="h-2.5 w-full rounded-md" />
        </div>
        <div className="flex-1 basis-[300px] bg-card border border-border rounded-[14px] p-4.5 flex flex-col gap-3">
          <Skeleton className="h-4 w-24 mb-1" />
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-2 w-full rounded" />
          ))}
        </div>
      </div>

      <div className="bg-card border border-border rounded-[14px] p-4.5 mb-4">
        <Skeleton className="h-4 w-32 mb-3.5" />
        <Skeleton className="h-12 w-full rounded-md" />
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="flex-1 basis-[280px] bg-card border border-border rounded-[14px] p-4.5 flex flex-col gap-2.5">
          <Skeleton className="h-4 w-20 mb-1" />
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
        <div className="flex-1 basis-[340px] bg-card border border-border rounded-[14px] p-4.5 flex flex-col gap-2.5">
          <Skeleton className="h-4 w-28 mb-1" />
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
