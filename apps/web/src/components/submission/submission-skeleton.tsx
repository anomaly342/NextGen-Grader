import { Skeleton } from '@repo/ui/skeleton';

/** The code placeholder's line widths. */
const CODE_LINE_WIDTHS = [
  'w-[55%]',
  'w-[20%]',
  'w-[40%]',
  'w-[48%]',
  'w-[62%]',
  'w-[74%]',
  'w-[10%]',
] as const;

/** The test case placeholders: Sample ones with room for their texts, then Hidden ones. */
const TESTCASE_KINDS = [
  'sample',
  'sample',
  'hidden',
  'hidden',
  'hidden',
] as const;

/** Placeholder for the Submission page: its title, the result, the test cases and the code beside them, sized as designed. */
export function SubmissionSkeleton() {
  return (
    <main className="mx-auto w-full max-w-350 flex-1 px-3 pt-3 pb-6 md:p-5">
      <div
        role="status"
        aria-label="Loading this Submission"
        className="@container flex flex-col gap-4 **:data-[slot=skeleton]:rounded-[6px] **:data-[slot=skeleton]:motion-reduce:animate-none"
      >
        <div className="flex flex-col gap-4.5 px-1 pt-1 pb-0.5">
          <Skeleton className="bg-border h-3 w-[min(320px,80%)]" />
          <div className="flex items-center gap-4">
            <Skeleton className="bg-border h-6.5 w-22.5" />
            <Skeleton className="bg-border h-3 w-37.5" />
          </div>
        </div>
        <div className="flex flex-col gap-4 @min-[976px]:flex-row @min-[976px]:items-start">
          <div className="flex min-w-0 flex-col gap-4 @min-[976px]:flex-[1_1_600px]">
            <div className="bg-card shadow-card flex flex-col gap-3.5 rounded-xl p-4 md:px-6 md:py-5">
              <div className="flex items-center justify-between">
                <Skeleton className="bg-border h-4.5 w-27.5" />
                <Skeleton className="bg-border h-8.5 w-32.5" />
              </div>
              <Skeleton className="h-3 w-[60%]" />
            </div>
            <Skeleton className="bg-border h-3.5 w-22.5" />
            <div className="-mt-1 flex flex-col gap-2">
              {TESTCASE_KINDS.map((kind, i) => (
                <TestcaseSkeleton key={i} isSample={kind === 'sample'} />
              ))}
            </div>
          </div>
          <div className="bg-card shadow-card flex min-w-0 flex-col gap-3.5 rounded-xl p-5 @min-[976px]:flex-[1_1_360px]">
            <Skeleton className="bg-border h-3.5 w-20" />
            {CODE_LINE_WIDTHS.map((width) => (
              <Skeleton key={width} className={`h-[11px] ${width}`} />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

/** Placeholder for one test case. */
function TestcaseSkeleton({ isSample }: { isSample: boolean }) {
  return (
    <div
      className={`bg-card shadow-card flex flex-col gap-4.5 rounded-xl px-5 py-3.5 ${isSample ? 'h-34.5' : 'h-13'}`}
    >
      <div className="flex min-h-6 items-center justify-between">
        <div className="flex gap-3.5">
          <Skeleton className="h-3 w-5" />
          <Skeleton className="bg-border h-3 w-24" />
        </div>
        <Skeleton className="h-3 w-16" />
      </div>
      {isSample && (
        <div className="flex gap-3">
          <Skeleton className="bg-toggle-track h-18 flex-1" />
          <Skeleton className="bg-toggle-track h-18 flex-1" />
        </div>
      )}
    </div>
  );
}
