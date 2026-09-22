import { Skeleton } from "@/components/ui/skeleton";

export default function AccountLoading() {
  return (
    <div className="max-w-[520px] mx-auto flex flex-col gap-4">
      <div className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-4">
        <Skeleton className="h-4 w-24 mb-1" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-11 w-36 rounded-lg" />
      </div>

      <div className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-4">
        <Skeleton className="h-4 w-32 mb-1" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-11 w-36 rounded-lg" />
      </div>

      <div className="bg-card border border-border rounded-[14px] p-5 flex items-center gap-3.5">
        <Skeleton className="w-10 h-10 rounded-full flex-none" />
        <Skeleton className="h-4 w-28 flex-1" />
        <Skeleton className="h-8 w-20 rounded-lg flex-none" />
      </div>
    </div>
  );
}
