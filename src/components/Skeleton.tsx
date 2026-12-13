import React from "react";

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = "" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`rq-skeleton rounded-xl ${className}`}
    />
  );
}

export function ListingGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-label="Loading listings"
      className="grid grid-cols-2 gap-2.5"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col"
        >
          <Skeleton className="w-full aspect-square rounded-none" />
          <div className="p-2 space-y-2">
            <Skeleton className="h-3.5 w-5/6" />
            <Skeleton className="h-3.5 w-2/3" />
            <div className="flex items-baseline gap-1.5 pt-1">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-3 w-8" />
            </div>
            <Skeleton className="h-2.5 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function OrdersListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div aria-label="Loading orders" className="flex flex-col gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-7 w-20 rounded-lg" />
            <Skeleton className="h-7 w-32 rounded-lg" />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Skeleton className="h-5 w-5 rounded-full shrink-0" />
            <Skeleton className="h-4 w-3/4" />
          </div>
          <div className="flex items-center justify-between pl-7 pt-2 border-t border-slate-100">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="h-11 w-full rounded-xl mt-1" />
        </div>
      ))}
    </div>
  );
}

export function PartnerJobsListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div aria-label="Loading active jobs" className="flex flex-col gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-7 w-20 rounded-lg" />
            <Skeleton className="h-7 w-28 rounded-lg" />
          </div>
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-5 rounded-full shrink-0" />
              <Skeleton className="h-4 w-2/3" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-5 rounded-full shrink-0" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-2">
            <Skeleton className="h-11 flex-1 rounded-xl" />
            <Skeleton className="h-11 w-24 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}
