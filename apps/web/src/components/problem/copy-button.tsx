'use client';

import { CheckIcon, CircleAlertIcon, CopyIcon } from 'lucide-react';
import { useState } from 'react';

/** How long the result shows before the button is "Copy" again. */
const RESULT_MS = 1600;

/** What the button shows before a copy and after one. */
const COPY_LOOKS = {
  idle: { label: '', icon: CopyIcon, className: 'text-primary' },
  copied: { label: 'Copied', icon: CheckIcon, className: 'text-success' },
  failed: {
    label: 'Copy failed',
    icon: CircleAlertIcon,
    className: 'text-destructive',
  },
} as const;

/** Copies `text`, then says for a moment whether it worked. */
export function CopyButton({
  text,
  description,
}: {
  text: string;
  /** What is copied, for screen readers: "input of test case 1". */
  description: string;
}) {
  // A new object for each copy, so copying again restarts the timer.
  const [result, setResult] = useState<{ look: 'copied' | 'failed' } | null>(
    null,
  );

  const copyText = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setResult({ look: 'copied' });
    } catch {
      // Refused by the browser, or a page not served over HTTPS.
      setResult({ look: 'failed' });
    }
  };

  const { label, icon: Icon, className } = COPY_LOOKS[result?.look ?? 'idle'];
  return (
    <>
      <button
        type="button"
        onClick={() => void copyText()}
        className={`focus-visible:ring-ring/50 -mx-2 ${result == null ? 'cursor-pointer' : ''} -my-2.5 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium focus-visible:ring-3 focus-visible:outline-none ${className}`}
      >
        <Icon aria-hidden className="size-3.5" />
        {label}
        <span className="sr-only"> {description}</span>
      </button>
      {/* Outside the button: a live region inside one is not reliably announced. */}
      <span role="status" className="sr-only">
        {result && label}
      </span>
    </>
  );
}
