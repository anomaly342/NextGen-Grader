import { describe, expect, test } from 'bun:test';
import { getPointsSoFar } from './submission-progress.ts';

type InputTestcases = Parameters<typeof getPointsSoFar>[1];

/** Test cases with the points each earned; null = not judged. */
function buildTestcases(...earned: (number | null)[]): InputTestcases {
  return earned.map((earnedPoints) => ({
    result: earnedPoints === null ? null : { earnedPoints },
  }));
}

describe('getPointsSoFar', () => {
  test('adds up the judged test cases of a Judge error', () => {
    expect(getPointsSoFar('JUDGE_ERROR', buildTestcases(25, null, 0, 50))).toBe(
      75,
    );
  });

  test('is 0 when the judged test cases earned nothing', () => {
    expect(getPointsSoFar('JUDGE_ERROR', buildTestcases(0, null))).toBe(0);
  });

  test('is null for a Judge error with nothing judged', () => {
    expect(
      getPointsSoFar('JUDGE_ERROR', buildTestcases(null, null)),
    ).toBeNull();
  });

  test('is null for any other status', () => {
    expect(getPointsSoFar('JUDGING', buildTestcases(25, null))).toBeNull();
  });
});
