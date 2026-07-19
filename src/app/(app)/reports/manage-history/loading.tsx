import { Skeleton } from "@/components/ui/skeleton";

export default function ManageHistoryLoading() {
  return (
    <div className="max-w-[560px] mx-auto flex flex-col gap-4">
      <div className="flex items-center gap-2.5">
        <Skeleton className="h-[38px] w-[38px] rounded-[10px]" />
        <Skeleton className="h-5 w-40" />
      </div>
      <div className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-4">
        <Skeleton className="h-9 w-full rounded-[10px]" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-11 w-36 rounded-lg" />
      </div>
    </div>
  );
}
