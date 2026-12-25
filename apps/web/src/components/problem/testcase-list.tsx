import { formatLimits } from '@repo/lib/classroom/limits';
import { formatPoints } from '@repo/lib/classroom/points';
import { TestcaseVisibility } from '@repo/prisma/enums';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@repo/ui/collapsible';
import { ChevronRightIcon } from 'lucide-react';
import { CopyButton } from '@/components/problem/copy-button';
import type { Problem, ProblemTestcase } from '@/lib/problems';

/** Every test case in order with its points. A Sample one opens to its input and expected output; a Hidden one is a plain row. */
export function TestcaseList({
  testcases,
  maxScore,
}: Pick<Problem, 'testcases' | 'maxScore'>) {
  return (
    <section aria-labelledby="h-tests" className="flex flex-col">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 pb-1.5">
        <h2 id="h-tests" className="text-base leading-6 font-medium">
          Test cases
        </h2>
        <span className="text-muted-foreground text-[13px] leading-4.5">
          {testcases.length} test {testcases.length === 1 ? 'case' : 'cases'},{' '}
          {maxScore} pts
        </span>
      </div>
      <ul>
        {testcases.map((testcase) => (
          <li key={testcase.position} className="border-divider border-t">
            {testcase.visibility === TestcaseVisibility.SAMPLE ? (
              <SampleTestcase testcase={testcase} />
            ) : (
              <div className="flex min-h-12 items-center gap-2.5 px-1 text-sm">
                <span aria-hidden className="size-4 shrink-0" />
                <TestcaseNumber testcase={testcase} />
                <TestcaseFacts testcase={testcase} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A Sample test case: its row is a button that shows its data. Find in page opens it too. */
function SampleTestcase({ testcase }: { testcase: ProblemTestcase }) {
  return (
    <Collapsible>
      <CollapsibleTrigger className="group/trigger focus-visible:ring-ring/50 flex min-h-12 w-full items-center gap-2.5 rounded-lg px-1 text-left text-sm focus-visible:ring-3 focus-visible:outline-none">
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0 transition-transform duration-150 group-data-panel-open/trigger:rotate-90 motion-reduce:transition-none"
        />
        <TestcaseNumber testcase={testcase} />
        <span className="bg-icon-well text-primary rounded-full px-2 py-px text-xs leading-4.5 font-medium">
          Sample
        </span>
        <TestcaseFacts testcase={testcase} />
      </CollapsibleTrigger>
      <CollapsibleContent hiddenUntilFound>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-3 pt-1 pr-1 pb-4 pl-7.5 md:grid-cols-[repeat(2,minmax(0,1fr))]">
          <TestcaseText
            label="Input"
            text={testcase.input ?? ''}
            position={testcase.position}
          />
          <TestcaseText
            label="Expected output"
            text={testcase.output ?? ''}
            position={testcase.position}
          />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** "#1", in a column as wide as "#100". */
function TestcaseNumber({ testcase }: { testcase: ProblemTestcase }) {
  return (
    <span className="min-w-8 font-mono text-[13px]">#{testcase.position}</span>
  );
}

/** The right side of a row: the test case's own limits, when it has any, and its points. */
function TestcaseFacts({ testcase }: { testcase: ProblemTestcase }) {
  const { timeLimit, memoryLimit } = formatLimits(
    testcase.timeLimitMs,
    testcase.memoryLimitMb,
  );
  const ownLimits = [timeLimit, memoryLimit]
    .filter((limit) => limit !== null)
    .join(', ');
  return (
    <span className="ml-auto inline-flex items-center gap-2.5 whitespace-nowrap">
      {ownLimits && (
        <span className="bg-toggle-track text-muted-foreground rounded-md px-1.75 py-px font-mono text-xs leading-4.5">
          <span className="sr-only">Own limits: </span>
          {ownLimits}
        </span>
      )}
      <span className="text-muted-foreground tabular-nums">
        {formatPoints(testcase.points)} pts
      </span>
    </span>
  );
}

/** One of a Sample test case's texts, with a copy button; a long one scrolls in its box. */
function TestcaseText({
  label,
  text,
  position,
}: {
  label: 'Input' | 'Expected output';
  text: string;
  position: ProblemTestcase['position'];
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-[13px] leading-4.5 font-medium">
          {label}
        </span>
        <CopyButton
          text={text}
          description={`${label.toLowerCase()} of test case ${position}`}
        />
      </div>
      <pre
        tabIndex={0}
        role="group"
        aria-label={`${label} of test case ${position}`}
        className="bg-background focus-visible:ring-ring/50 max-h-45 overflow-auto rounded-lg px-3 py-2.5 font-mono text-[13px] leading-5 focus-visible:ring-3 focus-visible:outline-none"
      >
        {text}
      </pre>
    </div>
  );
}
