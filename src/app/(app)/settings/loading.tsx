import { Skeleton } from "@/components/ui/skeleton";

export default function SettingsLoading() {
  return (
    <div className="max-w-[720px] mx-auto flex flex-col gap-4">
      <div className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-4">
        <Skeleton className="h-4 w-28 mb-1" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>

      <div className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-4">
        <Skeleton className="h-4 w-28" />
        <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      </div>

      <Skeleton className="h-11 w-36 rounded-lg" />

      <div className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-2.5">
        <Skeleton className="h-4 w-24 mb-2" />
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-[38px] w-full" />
        ))}
      </div>
    </div>
  );
}
