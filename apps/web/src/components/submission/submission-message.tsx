import type { ReactNode } from 'react';
import { HideBreadcrumb } from '@/components/common/hide-breadcrumb';

/** The page in place of a Submission that did not load or was not found: a card with an icon, what happened, and one action. */
export function SubmissionMessage({
  isError = false,
  icon,
  title,
  children,
  action,
}: {
  /** Something failed: announced at once, with a red icon. */
  isError?: boolean;
  icon: ReactNode;
  title: string;
  /** What the Student can do about it. */
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-350 flex-1 px-3 pt-3 pb-6 md:p-5">
      <HideBreadcrumb />
      <div
        role={isError ? 'alert' : undefined}
        className="bg-card shadow-card flex flex-col items-center gap-2.5 rounded-xl px-4 py-18 text-center"
      >
        <span
          aria-hidden
          className={`flex size-12 items-center justify-center rounded-full [&_svg]:size-5.5 ${isError ? 'bg-destructive-muted text-destructive' : 'bg-icon-well text-muted-foreground'}`}
        >
          {icon}
        </span>
        <h1 className="mt-1 text-2xl leading-tight font-medium md:text-[28px]">
          {title}
        </h1>
        <p className="text-muted-foreground max-w-95 text-sm">{children}</p>
        {action}
      </div>
    </main>
  );
}
