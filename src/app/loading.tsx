import { ListingGridSkeleton, Skeleton } from "@/components/Skeleton";

export default function HomeLoading() {
  return (
    <div className="flex-1 flex flex-col pb-6">
      <div className="rq-hero space-y-4">
        <Skeleton className="h-6 w-28 opacity-40" />
        <Skeleton className="h-8 w-3/4 opacity-40" />
        <Skeleton className="h-12 w-full opacity-60" />
      </div>
      <div className="px-4 mt-4 space-y-6">
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[78px] rounded-2xl" />
          ))}
        </div>
        <ListingGridSkeleton count={4} />
      </div>
    </div>
  );
}
