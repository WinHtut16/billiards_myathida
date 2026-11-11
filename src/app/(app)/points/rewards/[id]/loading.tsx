import { Skeleton } from "@/components/ui/skeleton";

export default function EditRewardLoading() {
  return (
    <div className="max-w-[560px] mx-auto">
      <div className="flex gap-1 rounded-xl bg-muted p-1 w-fit mb-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-24 rounded-lg" />
        ))}
      </div>
      <div className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-4">
        <Skeleton className="h-5 w-40" />
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full rounded-lg" />
        ))}
        <Skeleton className="h-10 w-full rounded-lg" />
      </div>
    </div>
  );
}
