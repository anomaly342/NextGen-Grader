'use client';

import { useRef, useState, type ReactNode } from 'react';

/** Longer code than this starts folded where the page is one column. */
const MAX_UNFOLDED_LINES = 24;

/**
 * The code's lines in a scrolling, focusable box. Beside the results it is at
 * most as tall as the window; below them (one column) it has no height limit,
 * and long code shows its first 20 lines and a button for the rest.
 */
export function FoldableCode({
  lineCount,
  children,
}: {
  lineCount: number;
  /** One element per line. */
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const codeRef = useRef<HTMLDivElement>(null);
  const isFolded = lineCount > MAX_UNFOLDED_LINES && !isOpen;

  const unfold = (): void => {
    setIsOpen(true);
    // The button goes away: keep the keyboard at the code it opened.
    codeRef.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <div
        ref={codeRef}
        tabIndex={0}
        role="region"
        aria-label="My code, read-only"
        className="border-divider focus-visible:ring-ring/50 overflow-auto border-t focus-visible:ring-3 focus-visible:outline-none focus-visible:ring-inset @min-[976px]:max-h-[calc(100vh-161px)]"
      >
        <code
          className={`inline-block min-w-full py-3 text-[13px] leading-5 ${isFolded ? '@max-[976px]:[&>:nth-child(n+21)]:hidden' : ''}`}
        >
          {children}
        </code>
      </div>
      {isFolded && (
        <button
          type="button"
          onClick={unfold}
          className="border-divider text-primary hover:bg-toggle-track focus-visible:ring-ring/50 flex min-h-11 w-full cursor-pointer items-center justify-center rounded-b-xl border-t text-sm font-medium focus-visible:ring-3 focus-visible:outline-none focus-visible:ring-inset @min-[976px]:hidden"
        >
          Show all {lineCount} lines
        </button>
      )}
    </>
  );
}
