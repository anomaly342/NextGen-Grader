'use client';

import { Button } from '@repo/ui/button';
import { CircleAlertIcon, RefreshCwIcon } from 'lucide-react';
import { SubmissionMessage } from '@/components/submission/submission-message';

/** Shown when a Submission page fails to load for any reason but not-found; `retry` renders it again. */
export default function SubmissionError({ retry }: { retry: () => void }) {
  return (
    <SubmissionMessage
      isError
      icon={<CircleAlertIcon />}
      title="Couldn’t load this Submission"
      action={
        <Button
          variant="outline"
          onClick={retry}
          className="border-input bg-card mt-0.5 h-11 gap-1.5 px-4"
        >
          <RefreshCwIcon aria-hidden />
          Retry
        </Button>
      }
    >
      Check your connection, then try again.
    </SubmissionMessage>
  );
}
