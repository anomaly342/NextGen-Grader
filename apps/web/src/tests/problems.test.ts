import { describe, expect, test } from 'bun:test';
import { sortProblems, type ProblemItem } from '@/lib/problems';

/** A Not tried Mandatory Problem with this title, Teacher position and late time. */
function makeProblem(
  title: string,
  position: number,
  lateAfter: string | null,
): ProblemItem {
  return {
    problemId: position,
    problemKind: 'MANDATORY',
    position,
    title,
    lateAfter,
    maxScore: 100,
    bestScore: null,
    progress: 'NOT_TRIED',
    isSolvedLate: false,
  };
}

describe('sortProblems', () => {
  test('due puts the soonest late time first, ties in Teacher order, and none last', () => {
    const inputProblems = [
      makeProblem('No late time', 1, null),
      makeProblem('Due 22 Dec', 2, '2026-12-22T16:59:00.000Z'),
      makeProblem('Due 8 Dec, second', 3, '2026-12-08T16:59:00.000Z'),
      makeProblem('Due 8 Dec, first', 0, '2026-12-08T16:59:00.000Z'),
    ];

    const actualProblems = sortProblems(inputProblems, 'due');

    expect(actualProblems.map(({ title }) => title)).toEqual([
      'Due 8 Dec, first',
      'Due 8 Dec, second',
      'Due 22 Dec',
      'No late time',
    ]);
  });

  test('due keeps Problems without a late time in Teacher order', () => {
    const inputProblems = [
      makeProblem('Third', 3, null),
      makeProblem('Due', 4, '2026-12-08T16:59:00.000Z'),
      makeProblem('First', 1, null),
      makeProblem('Second', 2, null),
    ];

    const actualProblems = sortProblems(inputProblems, 'due');

    expect(actualProblems.map(({ title }) => title)).toEqual([
      'Due',
      'First',
      'Second',
      'Third',
    ]);
  });
});
