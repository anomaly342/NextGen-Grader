import { Skeleton } from '@repo/ui/skeleton';

/** Course code, Section, Term, Language, Status. */
const FACT_COUNT = 5;

/** Lines of the placeholder description. */
const DESCRIPTION_LINE_WIDTHS = ['w-3/5', 'w-4/5', 'w-2/5'] as const;

/** Placeholder for the Overview tab: the name, the facts and the description, in their places. */
export function SectionOverviewSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading the Overview"
      className="flex flex-col gap-6"
    >
      <Skeleton
        aria-hidden
        className="h-7.5 w-2/3 max-w-96 motion-reduce:animate-none md:h-9"
      />
      <div
        aria-hidden
        className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-x-6 gap-y-4"
      >
        {Array.from({ length: FACT_COUNT }, (_, index) => (
          <div key={index} className="flex flex-col gap-1.5 py-0.5">
            <Skeleton className="h-3 w-16 motion-reduce:animate-none" />
            <Skeleton className="h-4 w-24 motion-reduce:animate-none" />
          </div>
        ))}
      </div>
      <div aria-hidden className="bg-border h-px" />
      <div aria-hidden className="flex flex-col gap-3">
        <Skeleton className="h-4 w-24 motion-reduce:animate-none" />
        {DESCRIPTION_LINE_WIDTHS.map((width) => (
          <Skeleton
            key={width}
            className={`h-3.5 max-w-[68ch] motion-reduce:animate-none ${width}`}
          />
        ))}
      </div>
    </div>
  );
}
