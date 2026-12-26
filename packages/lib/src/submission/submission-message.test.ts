import { describe, expect, test } from 'bun:test';
import type { Verdict } from '@repo/prisma';
import { getSubmissionMessage } from './submission-message.ts';

type InputSubmission = Parameters<typeof getSubmissionMessage>[0];

/** Test cases in order, each with its verdict; null = not judged. */
function buildTestcases(
  ...verdicts: (Verdict | null)[]
): InputSubmission['testcases'] {
  return verdicts.map((verdict, i) => ({
    position: i + 1,
    result: verdict && { verdict },
  }));
}

const DONE: InputSubmission = {
  status: 'DONE',
  rawScore: 100,
  isLate: false,
  hasHealthyWorker: true,
  problem: { allowLateSubmissions: true, latePenaltyPct: 20 },
  testcases: buildTestcases('ACCEPTED', 'ACCEPTED'),
};

describe('getSubmissionMessage', () => {
  test.each<[string, Partial<InputSubmission>, string]>([
    [
      'waiting',
      { status: 'QUEUED' },
      'In line to be judged. You can come back later.',
    ],
    [
      'waiting with no judge running',
      { status: 'QUEUED', hasHealthyWorker: false },
      'No judge is running right now. Your Submission is saved and will be judged as soon as one is back. You can leave this page and come back later.',
    ],
    [
      'judged, with no judge running any more',
      { hasHealthyWorker: false },
      'Every test case was accepted.',
    ],
    [
      'compiling',
      { status: 'COMPILING' },
      'Results show up as each test case finishes.',
    ],
    [
      'judging',
      { status: 'JUDGING' },
      'Results show up as each test case finishes.',
    ],
    ['all accepted', {}, 'Every test case was accepted.'],
    [
      'some accepted',
      { testcases: buildTestcases('ACCEPTED', 'WRONG_ANSWER', 'ACCEPTED') },
      '2 of 3 test cases were accepted.',
    ],
    [
      'late, all accepted',
      { isLate: true },
      'Every test case was accepted, for 100 pts. It was sent late, so 20% is taken off.',
    ],
    [
      'late, some accepted',
      {
        isLate: true,
        rawScore: 33.333333,
        testcases: buildTestcases('ACCEPTED', 'WRONG_ANSWER', 'TIME_LIMIT'),
      },
      '1 of 3 test cases were accepted, for 33.33 pts. It was sent late, so 20% is taken off.',
    ],
    [
      'late without a penalty',
      {
        isLate: true,
        problem: { allowLateSubmissions: true, latePenaltyPct: 0 },
      },
      'Every test case was accepted.',
    ],
    [
      'late while late Submissions are closed',
      {
        isLate: true,
        problem: { allowLateSubmissions: false, latePenaltyPct: 0 },
      },
      'Late Submissions are closed for this Problem, so late work scores 0.',
    ],
    [
      'a Compile error',
      { status: 'COMPILE_ERROR', testcases: buildTestcases(null) },
      "This is not a Try, so it doesn't count against you.",
    ],
    [
      'a Judge error on one test case',
      {
        status: 'JUDGE_ERROR',
        testcases: buildTestcases('ACCEPTED', 'ACCEPTED', null),
      },
      "Test case #3 couldn't be judged. Not your fault, your Teacher can rerun it.",
    ],
    [
      'a Judge error on three test cases',
      {
        status: 'JUDGE_ERROR',
        testcases: buildTestcases('ACCEPTED', null, null, null),
      },
      "Test cases #2, #3 and #4 couldn't be judged. Not your fault, your Teacher can rerun them.",
    ],
    [
      'a Judge error on more than three',
      {
        status: 'JUDGE_ERROR',
        testcases: buildTestcases('ACCEPTED', null, null, null, null),
      },
      "4 test cases couldn't be judged. Not your fault, your Teacher can rerun them.",
    ],
    [
      'a Judge error with nothing judged',
      { status: 'JUDGE_ERROR', testcases: buildTestcases(null, null) },
      "Your Submission couldn't be judged. Not your fault, your Teacher can rerun it.",
    ],
  ])('%s', (_label, inputChanges, expectedMessage) => {
    expect(getSubmissionMessage({ ...DONE, ...inputChanges })).toBe(
      expectedMessage,
    );
  });
});
