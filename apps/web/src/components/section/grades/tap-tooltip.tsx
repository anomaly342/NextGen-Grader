'use client';

import { Tooltip, TooltipContent, TooltipTrigger } from '@repo/ui/tooltip';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';

/**
 * A button whose only job is its tooltip. It opens on hover, keyboard focus
 * and tap (a plain tooltip never opens by touch), closes on Escape or a tap
 * elsewhere, and reads `description` to a screen reader without opening.
 */
export function TapTooltip({
  label,
  description,
  trigger,
  triggerClassName,
  contentClassName,
  children,
  ...contentProps
}: Pick<
  ComponentProps<typeof TooltipContent>,
  'side' | 'sideOffset' | 'align'
> & {
  /** The button's accessible name. */
  label: string;
  /** The tooltip's content as plain text. */
  description: string;
  /** What the button shows. */
  trigger: ReactNode;
  triggerClassName: string;
  /** The tooltip's own size and padding. */
  contentClassName: string;
  /** The tooltip's content. */
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const descriptionId = useId();
  return (
    <>
      <Tooltip open={isOpen} onOpenChange={setIsOpen}>
        <TooltipTrigger
          aria-label={label}
          aria-describedby={descriptionId}
          closeOnClick={false}
          onClick={() => setIsOpen(true)}
          className={`focus-visible:outline-primary cursor-default rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 ${triggerClassName}`}
        >
          {trigger}
        </TooltipTrigger>
        <TooltipContent
          {...contentProps}
          className={`text-card shadow-tooltip rounded-lg text-[13px] ${contentClassName}`}
        >
          {children}
        </TooltipContent>
      </Tooltip>
      <span id={descriptionId} hidden>
        {description}
      </span>
    </>
  );
}
