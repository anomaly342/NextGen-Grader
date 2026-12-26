'use client';

import type { Submission } from '@repo/lib/submission/submission';
import { SubmissionStatus } from '@repo/prisma/enums';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { CopyButton } from '@/components/common/copy-button';
import { ResultCard } from '@/components/submission/result-card';
import { TestcaseResults } from '@/components/submission/testcase-results';
import { useSubmission } from '@/hooks/use-submission';

/** The live part of the page: the status and score, the compiler's message, and every test case. */
export function SubmissionResults({
  initialSubmission,
}: {
  initialSubmission: Submission;
}) {
  const { data, isInProgress } = useSubmission(initialSubmission);
  const { status, compilerMessage, testcases, problem } = data;

  // The visited pages kept in the browser still show how far this Submission
  // was: drop them once it is judged, or when leaving before that.
  const router = useRouter();
  useEffect(() => {
    if (!isInProgress) return;
    return () => router.refresh();
  }, [isInProgress, router]);

  const hasNothingJudged =
    status === SubmissionStatus.JUDGE_ERROR &&
    testcases.every(({ result }) => result === null);
  return (
    <>
      <ResultCard submission={data} />
      {status === SubmissionStatus.COMPILE_ERROR && (
        <CompilerMessage message={compilerMessage ?? ''} />
      )}
      {status !== SubmissionStatus.COMPILE_ERROR && !hasNothingJudged && (
        <TestcaseResults
          testcases={testcases}
          status={status}
          problem={problem}
        />
      )}
    </>
  );
}

/** What the compiler printed, to read and copy. */
function CompilerMessage({ message }: { message: string }) {
  return (
    <section
      aria-labelledby="h-compiler"
      className="bg-card shadow-card rounded-xl px-4 pt-1.5 pb-4 md:px-6 md:pt-2 md:pb-6"
    >
      <div className="flex h-11 items-center justify-between gap-3">
        <h2 id="h-compiler" className="text-base font-medium">
          Compiler message
        </h2>
        <CopyButton text={message} description="compiler message" isIconOnly />
      </div>
      <pre
        tabIndex={0}
        role="group"
        aria-label="Compiler message"
        className="bg-background focus-visible:ring-ring/50 max-h-70 overflow-auto rounded-lg px-3 py-2.5 font-mono text-[13px] leading-5 wrap-anywhere whitespace-pre-wrap focus-visible:ring-3 focus-visible:outline-none"
      >
        {message}
      </pre>
    </section>
  );
}
