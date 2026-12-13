import { ListingGridSkeleton, Skeleton } from "@/components/Skeleton";

export default function RentLoading() {
  return (
    <div className="flex-1 flex flex-col px-4 py-6 max-w-3xl mx-auto w-full space-y-4">
      <div className="space-y-2">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-4 w-64" />
      </div>
      <Skeleton className="h-12 w-full rounded-2xl" />
      <ListingGridSkeleton count={6} />
    </div>
  );
}
