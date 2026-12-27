import type { GradeFigure } from '@repo/lib/classroom/grades';
import { OptionalMark } from '@/components/section/optional-mark';

/** The Student's points at the top of the tab: the first figure large, the others beside it. */
export function GradeFigures({ figures }: { figures: readonly GradeFigure[] }) {
  return (
    <dl
      aria-label="Your grade"
      className="flex flex-wrap items-end gap-x-12 gap-y-2.5"
    >
      {figures.map(({ part, label, amount, outOf }, index) => {
        const isMain = index === 0;
        return (
          <div
            key={part}
            className={`flex flex-col ${part === 'TOTAL' ? 'basis-full md:basis-auto' : ''}`}
          >
            <dt className="text-muted-foreground flex items-center gap-2 text-[13px] leading-4.5">
              {/* The dots name the bars' colours, so a single bar needs none. */}
              {part === 'MANDATORY' && figures.length > 1 && (
                <span
                  aria-hidden
                  className="bg-primary block size-2 shrink-0 rounded-full"
                />
              )}
              {part === 'OPTIONAL' && <OptionalMark />}
              {label}
            </dt>
            <dd className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span
                className={`font-medium tracking-[-0.01em] ${isMain ? 'text-4xl leading-11' : 'text-[22px] leading-8'}`}
              >
                {amount}
              </span>
              <span
                className={`text-muted-foreground leading-6 ${isMain ? 'text-base' : 'text-sm'}`}
              >
                {outOf}
              </span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
