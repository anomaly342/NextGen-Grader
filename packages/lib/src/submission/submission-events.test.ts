import { describe, expect, test } from 'bun:test';
import type { Submission, SubmissionTestcase } from './submission.ts';
import { addResult } from './submission-events.ts';

const TESTCASE: SubmissionTestcase = {
  position: 1,
  visibility: 'HIDDEN',
  points: 50,
  timeLimitMs: null,
  memoryLimitMb: null,
  input: null,
  expectedOutput: null,
  result: null,
};

const SUBMISSION: Submission = {
  id: 7,
  status: 'JUDGING',
  createdAt: '2026-12-22T07:05:00.000Z',
  score: null,
  rawScore: null,
  isLate: false,
  compilerMessage: null,
  hasHealthyWorker: true,
  problem: {
    id: 1,
    title: 'A + B',
    maxScore: 100,
    timeLimitMs: 1000,
    memoryLimitMb: 256,
    allowLateSubmissions: false,
    latePenaltyPct: 0,
  },
  classroom: { id: 1, name: 'Lab', language: 'CPP17', sectionNumber: 1 },
  testcases: [TESTCASE, { ...TESTCASE, position: 2 }],
};

describe('addResult', () => {
  test('fills in the Result of its own test case and leaves the rest', () => {
    const result = {
      verdict: 'ACCEPTED',
      earnedPoints: 50,
      timeMs: 12,
      memoryKb: 3277,
      output: null,
    } as const;
    expect(
      addResult(SUBMISSION, { submissionId: 7, position: 2, result }),
    ).toEqual({
      ...SUBMISSION,
      testcases: [TESTCASE, { ...TESTCASE, position: 2, result }],
    });
  });

  test('ends the wait for a judge, since one is running again', () => {
    const result = {
      verdict: 'ACCEPTED',
      earnedPoints: 50,
      timeMs: 12,
      memoryKb: 3277,
      output: null,
    } as const;
    const { hasHealthyWorker } = addResult(
      { ...SUBMISSION, hasHealthyWorker: false },
      { submissionId: 7, position: 1, result },
    );
    expect(hasHealthyWorker).toBe(true);
  });
});
