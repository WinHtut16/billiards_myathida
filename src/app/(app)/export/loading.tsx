import { Skeleton } from "@/components/ui/skeleton";

export default function ExportLoading() {
  return (
    <div className="max-w-[640px] flex flex-col gap-4">
      <div className="bg-card border border-border rounded-[14px] p-[22px]">
        <div className="flex items-center gap-2.5 mb-1.5">
          <Skeleton className="w-8 h-8 rounded-lg" />
          <Skeleton className="h-4 w-32" />
        </div>
        <Skeleton className="h-3.5 w-full mb-1.5" />
        <Skeleton className="h-3.5 w-2/3 mb-5" />

        <Skeleton className="h-9 w-full rounded-[11px] mb-4" />

        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
    </div>
  );
}
