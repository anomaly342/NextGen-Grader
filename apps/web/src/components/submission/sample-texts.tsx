import type {
  CutText,
  SubmissionTestcase,
} from '@repo/lib/submission/submission';

/** The fewest and most lines of text a box shows without scrolling. */
const MIN_BOX_LINES = 2;
const MAX_BOX_LINES = 8;

const LINE_HEIGHT_PX = 20;

/** A box's padding, top and bottom together. */
const BOX_PADDING_PX = 20;

/** A Sample test case's input, expected output and the Student's output side by side, in boxes of one height. */
export function SampleTexts({
  testcase: { position, input, expectedOutput, result },
  noOutputLabel,
}: {
  testcase: Pick<
    SubmissionTestcase,
    'position' | 'input' | 'expectedOutput' | 'result'
  >;
  /** Stands in for the Student's output while there is no Result. */
  noOutputLabel: string;
}) {
  // Not from the Student's output: the boxes keep their size when it arrives.
  const height = getBoxHeight([input, expectedOutput]);
  return (
    <div className="mt-2.5 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-3 gap-y-2 @min-[560px]:grid-cols-[repeat(3,minmax(0,1fr))]">
      <div className="col-span-2 @min-[560px]:col-span-1">
        <TextBox
          label="Input"
          position={position}
          content={input}
          height={height}
        />
      </div>
      <TextBox
        label="Expected output"
        position={position}
        content={expectedOutput}
        height={height}
      />
      <TextBox
        label="My output"
        position={position}
        content={result?.output?.text ? result.output : null}
        emptyLabel={result ? 'No output' : noOutputLabel}
        height={height}
      />
    </div>
  );
}

/** One text under its label, scrolling in its box; or `emptyLabel` when there is none. */
function TextBox({
  label,
  position,
  content,
  emptyLabel,
  height,
}: {
  label: 'Input' | 'Expected output' | 'My output';
  position: SubmissionTestcase['position'];
  content: CutText | null;
  emptyLabel?: string;
  height: number;
}) {
  return (
    <div className="min-w-0">
      <p className="text-muted-foreground flex h-8 items-center text-[13px] leading-4.5 whitespace-nowrap">
        {label}
      </p>
      <div
        className="bg-background has-[pre:focus-visible]:ring-ring/50 flex flex-col overflow-hidden rounded-lg has-[pre:focus-visible]:ring-3"
        style={{ height }}
      >
        {content ? (
          <pre
            tabIndex={0}
            role="group"
            aria-label={`${label}, test case ${position}`}
            className={`min-h-0 flex-1 overflow-auto px-3 font-mono text-[13px] leading-5 focus-visible:outline-none ${content.isCut ? 'py-2' : 'py-2.5'}`}
          >
            {content.text}
          </pre>
        ) : (
          <span className="text-muted-foreground px-3 py-2.5 text-[13px] leading-5">
            {emptyLabel}
          </span>
        )}
        {content?.isCut && (
          <span className="bg-divider text-badge-foreground px-3 py-0.75 text-xs">
            Too long, cut short here
          </span>
        )}
      </div>
    </div>
  );
}

/** Tall enough for the longest of `contents`, within a few lines. */
function getBoxHeight(contents: readonly (CutText | null)[]): number {
  const lineCounts = contents.map(
    (content) => content?.text.replace(/\n$/, '').split('\n').length ?? 0,
  );
  const lineCount = Math.min(
    MAX_BOX_LINES,
    Math.max(MIN_BOX_LINES, ...lineCounts),
  );
  return lineCount * LINE_HEIGHT_PX + BOX_PADDING_PX;
}
