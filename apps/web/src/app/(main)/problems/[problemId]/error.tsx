'use client';

import { Button } from '@repo/ui/button';
import { CircleAlertIcon, RefreshCwIcon } from 'lucide-react';
import { ProblemMessage } from '@/components/problem/problem-message';

/** Shown when a Problem page fails to load for any reason but not-found; `retry` renders it again. */
export default function ProblemError({ retry }: { retry: () => void }) {
  return (
    <ProblemMessage
      isError
      icon={<CircleAlertIcon />}
      title="Couldn’t load this Problem"
      action={
        <Button
          variant="outline"
          onClick={retry}
          className="border-input bg-card mt-2 h-11 gap-2 px-4 text-[15px]"
        >
          <RefreshCwIcon aria-hidden />
          Retry
        </Button>
      }
    >
      Check your connection, then try again.
    </ProblemMessage>
  );
}
