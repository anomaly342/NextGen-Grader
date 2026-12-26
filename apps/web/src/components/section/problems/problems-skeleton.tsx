import { Skeleton } from '@repo/ui/skeleton';

/** Each placeholder group: whether it has the Optional progress block, and its rows' title widths. */
const SKELETON_GROUPS = [
  {
    hasProgress: false,
    rowWidths: ['w-[62%]', 'w-[48%]', 'w-[70%]', 'w-[55%]'],
  },
  { hasProgress: true, rowWidths: ['w-[40%]', 'w-[58%]'] },
] as const;

/** Placeholder for the Problems tab: the order control, then each group's heading and rows, sized as designed. */
export function ProblemsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading Problems"
      className="flex flex-col gap-6"
    >
      <div aria-hidden className="-my-3 flex justify-start md:justify-end">
        <Skeleton className="bg-toggle-track h-9 w-full rounded-[10px] motion-reduce:animate-none md:w-65" />
      </div>
      {SKELETON_GROUPS.map(({ hasProgress, rowWidths }, groupIndex) => (
        <div key={groupIndex} aria-hidden className="flex flex-col">
          <Skeleton className="bg-border mb-3.5 h-3.5 w-24 rounded-[6px] motion-reduce:animate-none" />
          {hasProgress && (
            <div className="-mt-1 mb-3.5 flex max-w-full flex-col gap-2 md:max-w-110">
              <Skeleton className="h-2.5 w-[70%] rounded-[5px] motion-reduce:animate-none" />
              <Skeleton className="h-1.5 w-full rounded-full motion-reduce:animate-none" />
            </div>
          )}
          {rowWidths.map((width, rowIndex) => (
            <div
              key={rowIndex}
              className="border-divider flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 border-t py-4"
            >
              <div className="flex flex-[1_1_260px] flex-col gap-2">
                <Skeleton
                  className={`bg-border h-3.5 rounded-[6px] motion-reduce:animate-none ${width}`}
                />
                <Skeleton className="h-2.5 w-45 rounded-[5px] motion-reduce:animate-none" />
              </div>
              <Skeleton className="h-3 w-37.5 rounded-[6px] motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
