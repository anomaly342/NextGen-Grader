import { Skeleton } from '@repo/ui/skeleton';

/** Section teachers, then Classroom teachers. */
const LIST_COUNT = 2;

/** Placeholder rows in each list. */
const ROW_COUNT = 2;

/** Placeholder for the People tab: two titled lists of teachers, each a photo and a name. */
export function SectionPeopleSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading People"
      className="flex flex-col gap-6"
    >
      {Array.from({ length: LIST_COUNT }, (_, listIndex) => (
        <div key={listIndex} aria-hidden className="flex flex-col gap-1.5">
          <Skeleton className="my-1 h-4 w-32 motion-reduce:animate-none" />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-6">
            {Array.from({ length: ROW_COUNT }, (_, rowIndex) => (
              <div key={rowIndex} className="flex min-h-11 items-center gap-3">
                <Skeleton className="size-8 shrink-0 rounded-full motion-reduce:animate-none" />
                <Skeleton className="h-4 w-36 motion-reduce:animate-none" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
