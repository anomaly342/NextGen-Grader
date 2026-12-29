import { ClockService } from '@/clock/clock.service';
import type { PrismaService } from '@/prisma/prisma.service';
import { GradesService } from './grades.service';

describe('GradesService', () => {
  // Scoring one Submission reads nothing from the database.
  const service = new GradesService({} as PrismaService, new ClockService());
  const inputLateAfter = new Date('2026-10-20T16:59:00.000Z');
  const inputOneSecondLate = new Date('2026-10-20T16:59:01.000Z');

  describe('scoreSubmission', () => {
    it.each([
      {
        title: 'on time',
        inputRules: { lateAfter: inputLateAfter, allowLateSubmissions: true },
        inputSentAt: new Date('2026-10-20T16:58:59.000Z'),
        expected: { score: 50, isLate: false },
      },
      {
        title: 'exactly at the late time',
        inputRules: { lateAfter: inputLateAfter, allowLateSubmissions: true },
        inputSentAt: inputLateAfter,
        expected: { score: 50, isLate: false },
      },
      {
        title: 'late with a penalty',
        inputRules: { lateAfter: inputLateAfter, allowLateSubmissions: true },
        inputSentAt: inputOneSecondLate,
        expected: { score: 40, isLate: true },
      },
      {
        title: 'late while late Submissions are closed',
        inputRules: { lateAfter: inputLateAfter, allowLateSubmissions: false },
        inputSentAt: inputOneSecondLate,
        expected: { score: 0, isLate: true },
      },
      {
        title: 'no late time',
        inputRules: { lateAfter: null, allowLateSubmissions: false },
        inputSentAt: inputOneSecondLate,
        expected: { score: 50, isLate: false },
      },
    ])(
      'scores a raw 50 under a 20% late penalty: $title',
      ({ inputRules, inputSentAt, expected }) => {
        const actualScore = service.scoreSubmission(
          { ...inputRules, latePenaltyPct: 20 },
          inputSentAt,
          50,
        );

        expect(actualScore).toEqual(expected);
      },
    );
  });
});
