'use client';

import { PageError } from '@/components/common/page-error';

/** Shown when a Problem's My Submissions page fails to load for any reason but not-found; `retry` renders it again. */
export default function ProblemSubmissionsError({
  retry,
}: {
  retry: () => void;
}) {
  return <PageError title="Couldn't load your Submissions" retry={retry} />;
}
