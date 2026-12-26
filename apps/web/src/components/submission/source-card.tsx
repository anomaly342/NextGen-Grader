import { SOURCE_FILE_EXTENSION } from '@repo/lib/classroom/source-file';
import type { Submission } from '@repo/lib/submission/submission';
import { DownloadIcon } from 'lucide-react';
import { FoldableCode } from '@/components/submission/foldable-code';
import { highlightCode } from '@/lib/highlight-code';

/** A digit's width and the space around a line number, in px. */
const DIGIT_WIDTH_PX = 8;
const GUTTER_PADDING_PX = 32;

/** The uploaded code, read-only, coloured on the server, with a link that downloads the file. */
export async function SourceCard({
  submissionId,
  source,
  language,
}: {
  submissionId: Submission['id'];
  source: string;
  language: Submission['classroom']['language'];
}) {
  const lines = await highlightCode(source, language);
  const gutterWidth =
    String(lines.length).length * DIGIT_WIDTH_PX + GUTTER_PADDING_PX;
  return (
    <section
      aria-labelledby="h-code"
      className="bg-card shadow-card overflow-hidden rounded-xl"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-1 md:px-5 md:py-1.5">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
          <h2 id="h-code" className="text-base font-medium">
            My code
          </h2>
          <span className="text-muted-foreground text-[13px] leading-4.5">
            <span className="font-mono">
              Main{SOURCE_FILE_EXTENSION[language]}
            </span>
            , {lines.length} {lines.length === 1 ? 'line' : 'lines'}
          </span>
        </div>
        <a
          href={`/api/submissions/${submissionId}/source`}
          download
          className="text-primary hover:bg-toggle-track focus-visible:ring-ring/50 -mr-2.5 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium focus-visible:ring-3 focus-visible:outline-none"
        >
          <DownloadIcon aria-hidden className="size-3.75" />
          Download
        </a>
      </div>
      <FoldableCode lineCount={lines.length}>
        {lines.map((tokens, i) => (
          <span key={i} className="flex min-h-5">
            <span
              aria-hidden
              className="bg-card text-muted-foreground sticky left-0 shrink-0 pr-3.5 text-right select-none"
              style={{ width: gutterWidth }}
            >
              {i + 1}
            </span>
            <span className="pr-5 whitespace-pre">
              {tokens.map(({ content, color }, j) => (
                <span key={j} style={{ color }}>
                  {content}
                </span>
              ))}
              {'\n'}
            </span>
          </span>
        ))}
      </FoldableCode>
    </section>
  );
}
