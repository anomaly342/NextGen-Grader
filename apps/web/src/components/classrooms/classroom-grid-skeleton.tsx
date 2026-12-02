import { Skeleton } from '@repo/ui/skeleton';

const CARD_COUNT = 8;

/** Placeholder cards while My Classrooms loads for the first time. */
export function ClassroomGridSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading your Classrooms"
      className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-4"
    >
      {Array.from({ length: CARD_COUNT }, (_, index) => (
        <div
          key={index}
          aria-hidden
          className="bg-card overflow-hidden rounded-xl border"
        >
          <div className="flex min-h-31 flex-col gap-2.5 bg-[#f1f3f6] px-5 py-4.5">
            <Skeleton className="h-3 w-21 bg-[#e1e5eb] motion-reduce:animate-none" />
            <Skeleton className="h-5 w-4/5 bg-[#dde1e7] motion-reduce:animate-none" />
            <Skeleton className="h-3 w-18 bg-[#e1e5eb] motion-reduce:animate-none" />
          </div>
          <div className="flex min-h-13 items-center gap-4 border-t px-5">
            <Skeleton className="h-3 w-16 motion-reduce:animate-none" />
            <Skeleton className="h-3 w-12 motion-reduce:animate-none" />
          </div>
        </div>
      ))}
    </div>
  );
}
