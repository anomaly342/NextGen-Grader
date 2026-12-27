import { GRADE_STATUS } from '@repo/lib/classroom/grade-status';
import type { GradeItem } from '@repo/lib/classroom/grades';
import { formatPoints } from '@repo/lib/classroom/points';
import { LATE_CLOSED_MESSAGE } from '@repo/lib/submission/submission-message';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@repo/ui/table';
import { InfoIcon } from 'lucide-react';
import { useId } from 'react';
import { OptionalMark } from '@/components/section/optional-mark';
import { TapTooltip } from '@/components/section/grades/tap-tooltip';

/**
 * Every row is a grid, so the title takes the width the numbers leave. The
 * explicit roles keep the table a table for screen readers, which `display`
 * would undo. The transparent backgrounds undo shadcn's row hover: the table
 * is read-only.
 */
const ROW_CLASS =
  'grid grid-cols-[minmax(0,1fr)_66px_32px] items-center gap-x-4 border-t border-b-0 px-3 hover:bg-transparent has-aria-expanded:bg-transparent md:grid-cols-[minmax(0,1fr)_84px_84px]';

/** A row of one assignment, or of a part's total. */
const SCORE_ROW_CLASS = `${ROW_CLASS} min-h-11.5 py-2.75`;

const HEAD_CLASS =
  'text-muted-foreground h-auto p-0 text-[13px] leading-4.5 font-normal';

const NUMBER_CELL_CLASS = 'p-0 text-right text-sm leading-5.5';

/** One part of the table: its assignments and what they add up to. */
export interface GradePart {
  readonly title: string;
  readonly isOptional: boolean;
  /** Shown in place of the rows when there are none. */
  readonly emptyText: string;
  /** In the Teacher's order. */
  readonly items: readonly GradeItem[];
  readonly sums: { readonly best: number; readonly max: number };
}

/** The assignments of each part with the Student's Best scores, and each part's total. */
export function GradeTable({ parts }: { parts: readonly GradePart[] }) {
  return (
    <div className="-mx-3 *:data-[slot=table-container]:overflow-visible">
      <Table role="table" aria-label="Problem scores" className="block">
        <TableHeader role="rowgroup" className="block [&_tr]:border-b-0">
          <TableRow role="row" className={`${ROW_CLASS} border-t-0 py-2`}>
            <TableHead role="columnheader" className={HEAD_CLASS}>
              Problem
            </TableHead>
            <TableHead
              role="columnheader"
              className={`${HEAD_CLASS} text-right`}
            >
              Best score
            </TableHead>
            <TableHead
              role="columnheader"
              className={`${HEAD_CLASS} text-right`}
            >
              Max<span className="max-md:sr-only"> score</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        {parts.map((part) => (
          <GradePartRows key={part.title} part={part} />
        ))}
      </Table>
    </div>
  );
}

/** A part's heading row, its assignments and their total. */
function GradePartRows({ part }: { part: GradePart }) {
  const { title, isOptional, emptyText, items, sums } = part;
  const headingId = useId();
  return (
    <TableBody
      role="rowgroup"
      aria-labelledby={headingId}
      className="block [&_tr:last-child]:border-t"
    >
      <TableRow
        role="row"
        className={`${ROW_CLASS} border-divider-group bg-group-row hover:bg-group-row py-2.75`}
      >
        <TableCell role="cell" colSpan={3} className="col-span-full p-0">
          <h2
            id={headingId}
            className="flex items-center gap-2 text-base leading-6 font-medium"
          >
            {isOptional && <OptionalMark />}
            {title}
          </h2>
        </TableCell>
      </TableRow>
      {items.length === 0 ? (
        <TableRow
          role="row"
          className={`${ROW_CLASS} border-divider-group py-3`}
        >
          <TableCell
            role="cell"
            colSpan={3}
            className="text-muted-foreground col-span-full p-0 text-sm leading-5"
          >
            {emptyText}
          </TableCell>
        </TableRow>
      ) : (
        <>
          {items.map((item, index) => (
            <GradeRow
              key={item.problemId ?? `not-open-${index}`}
              item={item}
              isFirst={index === 0}
            />
          ))}
          <TableRow
            role="row"
            className={`${SCORE_ROW_CLASS} border-divider-total font-medium`}
          >
            <TableCell role="cell" className="p-0 text-[15px] leading-5.5">
              Total pts
            </TableCell>
            <TableCell role="cell" className={NUMBER_CELL_CLASS}>
              {formatPoints(sums.best)}
            </TableCell>
            <TableCell
              role="cell"
              className={`${NUMBER_CELL_CLASS} text-muted-foreground`}
            >
              {formatPoints(sums.max)}
            </TableCell>
          </TableRow>
        </>
      )}
    </TableBody>
  );
}

/** One assignment, read-only: its title or "Not open yet", its late marker, Best score and max score. */
function GradeRow({ item, isFirst }: { item: GradeItem; isFirst: boolean }) {
  const { title, bestScore, maxScore, status } = item;
  return (
    <TableRow
      role="row"
      className={`${SCORE_ROW_CLASS} ${isFirst ? 'border-divider-group' : 'border-divider'}`}
    >
      <TableCell
        role="cell"
        className="min-w-0 p-0 text-[15px] leading-5.5 wrap-anywhere whitespace-normal"
      >
        {status === GRADE_STATUS.NOT_OPEN ? (
          <span className="text-muted-foreground">Not open yet</span>
        ) : (
          <>
            {title}
            <LateMarker item={item} />
          </>
        )}
      </TableCell>
      <TableCell
        role="cell"
        className={`${NUMBER_CELL_CLASS} ${bestScore === null ? 'text-muted-foreground' : ''}`}
      >
        {bestScore === null ? '—' : formatPoints(bestScore)}
      </TableCell>
      <TableCell
        role="cell"
        className={`${NUMBER_CELL_CLASS} text-muted-foreground`}
      >
        {formatPoints(maxScore)}
      </TableCell>
    </TableRow>
  );
}

/** "late" or "Solved late" beside the title (under it on a phone), with the reason when that work scores 0. */
function LateMarker({ item }: { item: GradeItem }) {
  const { status, bestScore } = item;
  const isLateWorkZero =
    status === GRADE_STATUS.SOLVED_LATE ||
    status === GRADE_STATUS.LATE_NOT_COUNTED;
  if (!isLateWorkZero && status !== GRADE_STATUS.LATE_COUNTED) return null;
  return (
    <span className="mt-1 flex items-center gap-1 md:-mt-0.5 md:ml-2.5 md:inline-flex md:align-middle">
      <span className="bg-warning-muted text-warning rounded-full px-2 py-px text-xs leading-4.5 whitespace-nowrap">
        {status === GRADE_STATUS.SOLVED_LATE ? 'Solved late' : 'late'}
      </span>
      {isLateWorkZero && (
        // 44px to touch without growing the row.
        <span className="-my-3.25 inline-flex">
          <TapTooltip
            // An on-time Try may have scored before the late one solved it.
            label={
              bestScore === 0
                ? 'Why 0 points?'
                : 'Why does late work not count?'
            }
            description={LATE_CLOSED_MESSAGE}
            sideOffset={-4}
            contentClassName="w-60 py-2 leading-4.5"
            triggerClassName="text-muted-foreground flex size-11 items-center justify-center"
            trigger={<InfoIcon aria-hidden className="size-4" />}
          >
            {LATE_CLOSED_MESSAGE}
          </TapTooltip>
        </span>
      )}
    </span>
  );
}
