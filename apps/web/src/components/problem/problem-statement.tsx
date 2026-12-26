import { DownloadIcon, ExternalLinkIcon, FileIcon } from 'lucide-react';
import { StatementMarkdown } from '@/components/problem/statement-markdown';
import type { Problem } from '@/lib/problems';

/** A link on a PDF's bar. */
const PDF_LINK_CLASS =
  'text-primary cursor-default focus-visible:ring-ring/50 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium focus-visible:ring-3 focus-visible:outline-none [&_svg]:size-[15px]';

/** What to solve: the Markdown statement, its PDFs in order (each a bar to open or download it), or both. */
export function ProblemStatement({
  problem: { id, statement, statementPdfSha1s },
}: {
  problem: Pick<Problem, 'id' | 'statement' | 'statementPdfSha1s'>;
}) {
  return (
    <section aria-labelledby="h-statement" className="flex flex-col gap-3.5">
      <h2 id="h-statement" className="text-base leading-6 font-medium">
        Statement
      </h2>
      {statement !== null && <StatementMarkdown statement={statement} />}
      {statementPdfSha1s.length > 0 && (
        <ul className="flex flex-col gap-4">
          {statementPdfSha1s.map((sha1, i) => {
            const href = `/api/problems/${id}/statement-pdfs/${sha1}`;
            const name =
              statementPdfSha1s.length === 1
                ? 'Statement PDF'
                : `Statement PDF ${i + 1}`;
            return (
              <li
                key={sha1}
                className="bg-background flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[10px] border py-1.5 pr-1.5 pl-3.5"
              >
                <span className="inline-flex min-w-0 items-center gap-2 text-sm">
                  <FileIcon
                    aria-hidden
                    className="text-destructive size-4 shrink-0"
                  />
                  {name}
                </span>
                <span className="inline-flex items-center">
                  <a
                    href={href}
                    target="_blank"
                    rel="noreferrer"
                    className={PDF_LINK_CLASS}
                  >
                    <ExternalLinkIcon aria-hidden className="cursor-pointer" />
                    <span className="sr-only">Open {name} in a new tab</span>
                  </a>
                  <a href={href} download className={PDF_LINK_CLASS}>
                    <DownloadIcon aria-hidden className="cursor-pointer" />
                    <span className="sr-only">Download {name}</span>
                  </a>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
