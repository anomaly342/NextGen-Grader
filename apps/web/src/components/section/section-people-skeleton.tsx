import { Separator } from '@repo/ui/separator';
import { Skeleton } from '@repo/ui/skeleton';
import { Fragment } from 'react';

/** Placeholder row counts for Section teachers, Classroom teachers and Classmates. */
const LIST_ROW_COUNTS = [2, 2, 6] as const;

/** Placeholder for the People tab: teachers and classmates, each a photo and a name. */
export function SectionPeopleSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading People"
      className="flex flex-col gap-6"
    >
      {LIST_ROW_COUNTS.map((rowCount, listIndex) => (
        <Fragment key={listIndex}>
          {listIndex > 0 && <Separator />}
          <div aria-hidden className="flex flex-col gap-1.5">
            <Skeleton className="my-1 h-4 w-32 motion-reduce:animate-none" />
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(240px,100%),1fr))] gap-x-6">
              {Array.from({ length: rowCount }, (_, rowIndex) => (
                <div
                  key={rowIndex}
                  className="flex min-h-11 items-center gap-3"
                >
                  <Skeleton className="size-8 shrink-0 rounded-full motion-reduce:animate-none" />
                  <Skeleton className="h-4 w-36 motion-reduce:animate-none" />
                </div>
              ))}
            </div>
          </div>
        </Fragment>
      ))}
    </div>
  );
}
