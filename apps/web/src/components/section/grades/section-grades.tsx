import {
  getGradeFigures,
  getMandatoryWorking,
  getOptionalLabel,
  getOptionalWorking,
  type GradeItem,
  type Grades,
} from '@repo/lib/classroom/grades';
import { GradingMode } from '@repo/prisma/enums';
import { GradeBar } from '@/components/section/grades/grade-bar';
import { GradeFigures } from '@/components/section/grades/grade-figures';
import {
  GradeTable,
  type GradePart,
} from '@/components/section/grades/grade-table';

/**
 * The Grades tab: the points under the Classroom's grading mode, a bar per
 * part that says how its points are worked out, and the opened assignments behind
 * them. All-mandatory shows only the Mandatory part.
 */
export function SectionGrades({ grades }: { grades: Grades }) {
  const { gradingMode, mandatoryPoints, mandatoryShare, optional } = grades;
  const optionalLabel = getOptionalLabel(gradingMode);
  const { MANDATORY: mandatoryItems = [], OPTIONAL: optionalItems = [] } =
    Object.groupBy(grades.items, ({ problemKind }) => problemKind);
  const mandatorySums = sumScores(mandatoryItems);
  const optionalSums = sumScores(optionalItems);
  const parts: GradePart[] = [
    {
      title: 'Mandatory',
      isOptional: false,
      emptyText: 'No Mandatory Problems yet.',
      items: mandatoryItems,
      sums: mandatorySums,
    },
  ];
  if (optional) {
    parts.push({
      title: optionalLabel,
      isOptional: true,
      emptyText: 'No Optional Problems yet.',
      items: optionalItems,
      sums: optionalSums,
    });
  }

  return (
    <div className="flex flex-col gap-4 tabular-nums">
      <h1 className="sr-only">Grades</h1>
      <div className="mb-1 flex flex-col gap-3.5">
        <GradeFigures figures={getGradeFigures(grades)} />
        {/* A bonus comes on top of the total, so its bar stands apart. */}
        <div
          className={`flex ${gradingMode === GradingMode.MANDATORY_AND_BONUS ? 'gap-4' : 'gap-0.75'}`}
        >
          <GradeBar
            title="Mandatory"
            share={mandatoryShare}
            points={mandatoryPoints}
            working={
              mandatoryItems.length === 0
                ? null
                : getMandatoryWorking(
                    mandatorySums.best,
                    mandatorySums.max,
                    mandatoryPoints,
                    mandatoryShare,
                  )
            }
          />
          {optional && (
            <GradeBar
              title={optionalLabel}
              isOptional
              share={optional.share}
              points={optional.points}
              working={
                optionalItems.length === 0
                  ? null
                  : getOptionalWorking(optionalSums.best, optional)
              }
            />
          )}
        </div>
      </div>
      <GradeTable parts={parts} />
    </div>
  );
}

/** The Best scores (no Try = 0) and the max scores added up. */
function sumScores(items: readonly GradeItem[]): GradePart['sums'] {
  let best = 0;
  let max = 0;
  for (const { bestScore, maxScore } of items) {
    best += bestScore ?? 0;
    max += maxScore;
  }
  return { best, max };
}
