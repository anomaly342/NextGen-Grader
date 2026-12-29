import {
  getGradeFigures,
  getGradeParts,
  type Grades,
} from '@repo/lib/classroom/grades';
import { GradingMode } from '@repo/prisma/enums';
import { GradeBar } from '@/components/section/grades/grade-bar';
import { GradeFigures } from '@/components/section/grades/grade-figures';
import { GradeTable } from '@/components/section/grades/grade-table';

/**
 * The Grades tab: the points under the Classroom's grading mode, a bar per
 * part that says how its points are worked out, and the opened assignments behind
 * them. All-mandatory shows only the Mandatory part.
 */
export function SectionGrades({ grades }: { grades: Grades }) {
  const parts = getGradeParts(grades);
  return (
    <div className="flex flex-col gap-4 tabular-nums">
      <h1 className="sr-only">Grades</h1>
      <div className="mb-1 flex flex-col gap-3.5">
        <GradeFigures figures={getGradeFigures(grades)} />
        {/* A bonus comes on top of the total, so its bar stands apart. */}
        <div
          className={`flex ${grades.gradingMode === GradingMode.MANDATORY_AND_BONUS ? 'gap-4' : 'gap-0.75'}`}
        >
          {parts.map((part) => (
            <GradeBar key={part.problemKind} part={part} />
          ))}
        </div>
      </div>
      <GradeTable parts={parts} />
    </div>
  );
}
