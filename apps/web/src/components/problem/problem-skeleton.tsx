import { Skeleton } from '@repo/ui/skeleton';

/** The statement placeholder's line widths. */
const LINE_WIDTHS = [
  'w-[96%]',
  'w-[90%]',
  'w-[94%]',
  'w-[60%]',
  'w-[92%]',
  'w-[85%]',
  'w-[40%]',
] as const;

/** How many test case rows the placeholder has. */
const TESTCASE_ROWS = 5;

/** Placeholder for the Problem page: its title, the statement card and the two cards beside it, sized as designed. */
export function ProblemSkeleton() {
  return (
    <main className="mx-auto w-full max-w-350 flex-1 px-3 pt-3 pb-6 md:p-5">
      <div
        role="status"
        aria-label="Loading this Problem"
        className="@container flex flex-col gap-4 **:data-[slot=skeleton]:rounded-[6px] **:data-[slot=skeleton]:motion-reduce:animate-none"
      >
        <div className="flex flex-col gap-3 p-1">
          <Skeleton className="bg-border h-3 w-65 max-w-full" />
          <Skeleton className="bg-border h-6.5 w-[min(420px,85%)]" />
          <Skeleton className="bg-border h-3 w-60 max-w-full" />
        </div>
        <div className="flex flex-col gap-4 @min-[916px]:flex-row @min-[916px]:items-start">
          <div className="bg-card shadow-card flex min-w-0 flex-col gap-3 rounded-xl px-4 py-5 md:p-6 @min-[916px]:flex-[999_1_560px]">
            <Skeleton className="bg-border h-3.5 w-30" />
            {LINE_WIDTHS.map((width) => (
              <Skeleton key={width} className={`h-[11px] ${width}`} />
            ))}
            <span className="bg-divider my-3 h-px" />
            <Skeleton className="bg-border h-3.5 w-27.5" />
            {Array.from({ length: TESTCASE_ROWS }, (_, i) => (
              <span
                key={i}
                className="border-divider flex justify-between border-t py-3"
              >
                <Skeleton className="h-3 w-22.5" />
                <Skeleton className="h-3 w-11" />
              </span>
            ))}
          </div>
          <div className="flex min-w-0 flex-col gap-4 @min-[916px]:flex-[1_1_340px]">
            <div className="bg-card shadow-card flex flex-col gap-3 rounded-xl px-4 py-5 md:p-6">
              <Skeleton className="bg-border h-3.5 w-20" />
              <Skeleton className="bg-toggle-track h-18" />
            </div>
            <div className="bg-card shadow-card flex flex-col gap-3 rounded-xl px-4 py-5 md:p-6">
              <Skeleton className="bg-border h-3.5 w-20" />
              <Skeleton className="bg-toggle-track h-33" />
              <Skeleton className="h-11" />
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
