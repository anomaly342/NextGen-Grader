import { Skeleton } from '@repo/ui/skeleton';

/** Each placeholder figure: its label's and its number's size. */
const FIGURE_SIZES = [
  { label: 'w-12', number: 'h-7.5 w-32.5' },
  { label: 'w-17.5', number: 'h-5 w-21' },
  { label: 'w-15', number: 'h-5 w-17' },
] as const;

/** Each placeholder part's title widths, one per row. */
const PART_ROW_WIDTHS = [
  ['w-37.5', 'w-27.5', 'w-40', 'w-30', 'w-42.5', 'w-22.5', 'w-10'],
  ['w-27.5', 'w-24', 'w-37.5', 'w-35', 'w-10'],
] as const;

/** One grey line; `className` sizes it. */
const LINE_CLASS = 'h-[11px] rounded-[6px] motion-reduce:animate-none';

/** Placeholder for the Grades tab: the figures, the bar, then each part's heading and rows, sized as designed. */
export function SectionGradesSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading your grades"
      className="flex flex-col gap-6"
    >
      <div aria-hidden className="flex flex-col gap-4.5">
        <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
          {FIGURE_SIZES.map(({ label, number }, index) => (
            <div
              key={label}
              className={`flex flex-col gap-2.5 ${index === 0 ? 'basis-full md:basis-auto' : ''}`}
            >
              <Skeleton className={`${LINE_CLASS} ${label}`} />
              <Skeleton
                className={`bg-border rounded-[6px] motion-reduce:animate-none ${number}`}
              />
            </div>
          ))}
        </div>
        <Skeleton className="bg-border h-2 rounded-full motion-reduce:animate-none" />
      </div>
      <div aria-hidden className="flex flex-col">
        <div className="flex justify-between pb-3">
          <Skeleton className={`${LINE_CLASS} w-13.5`} />
          <div className="flex gap-6">
            <Skeleton className={`${LINE_CLASS} w-13.5`} />
            <Skeleton className={`${LINE_CLASS} w-7.5`} />
          </div>
        </div>
        {PART_ROW_WIDTHS.map((rowWidths, partIndex) => (
          <div key={partIndex} className="flex flex-col">
            <div className="border-divider-group bg-group-row -mx-3 border-y px-3 py-4">
              <Skeleton className="bg-divider-total h-3.5 w-37.5 rounded-[6px] motion-reduce:animate-none" />
            </div>
            {rowWidths.map((width, rowIndex) => (
              <div
                key={rowIndex}
                className={`flex h-11.5 items-center justify-between border-t ${rowIndex === 0 ? 'border-transparent' : 'border-divider'}`}
              >
                <Skeleton
                  className={`h-3.25 rounded-[6px] motion-reduce:animate-none ${width}`}
                />
                <div className="flex gap-12">
                  <Skeleton className={`${LINE_CLASS} w-7.5`} />
                  <Skeleton className={`${LINE_CLASS} w-7.5`} />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
