import type { ShareWorking } from '@repo/lib/classroom/grades';
import { TapTooltip } from '@/components/section/grades/tap-tooltip';

/**
 * One part of the grade as a bar: as long as the points it is worth beside the
 * other part, filled by the share earned. Its tooltip works the points out.
 */
export function GradeBar({
  title,
  isOptional = false,
  share,
  points,
  working,
}: {
  title: string;
  /** Fills with the Optional accent; the tooltip keeps to the bar's right end. */
  isOptional?: boolean;
  /** The points earned, as the API works them out. */
  share: number;
  /** The most the part is worth. */
  points: number;
  /** null when the Section has no opened Problem in this part. */
  working: ShareWorking | null;
}) {
  return (
    <div className="relative h-2 min-w-0 basis-0" style={{ flexGrow: points }}>
      <TapTooltip
        label={`${title}: how it is worked out`}
        description={
          working ? `${working.earned}. ${working.result}` : 'No Problems yet'
        }
        side="bottom"
        // Under the 8px bar, not under the 44px button around it.
        sideOffset={-6}
        align={isOptional ? 'end' : 'center'}
        contentClassName="flex-col items-start gap-0 px-3.5 py-2.5 leading-5 tabular-nums"
        triggerClassName="absolute inset-x-0 -top-4.5 z-3 flex h-11 items-center"
        trigger={
          <span className="bg-border block h-2 w-full overflow-hidden rounded-full">
            <span
              className={`block h-full rounded-full ${isOptional ? 'bg-optional' : 'bg-primary'}`}
              style={{ width: `${(share / points) * 100}%` }}
            />
          </span>
        }
      >
        <span className="font-medium">{title}</span>
        <span>{working?.earned ?? 'No Problems yet'}</span>
        {working && <span className="text-card/80">{working.result}</span>}
      </TapTooltip>
    </div>
  );
}
