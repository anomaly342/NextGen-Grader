import { describe, expect, test } from 'bun:test';
import { formatLateTime } from './late-time.ts';

describe('formatLateTime', () => {
  /** 17:00 on Thu 17 Dec 2026 in Bangkok. */
  const inputNow = new Date('2026-12-17T10:00:00.000Z');

  test.each([
    ['later today', '2026-12-17T16:59:00.000Z', 'Due today, 23:59', true],
    ['earlier today', '2026-12-17T02:00:00.000Z', 'Due today, 09:00', false],
    ['tomorrow', '2026-12-18T16:59:00.000Z', 'Due tomorrow, 23:59', true],
    [
      'tomorrow in Bangkok while still today in UTC',
      '2026-12-17T17:30:00.000Z',
      'Due tomorrow, 00:30',
      true,
    ],
    ['in two days', '2026-12-19T16:59:00.000Z', 'Due Sat 19 Dec, 23:59', false],
    ['a past day', '2026-12-01T16:59:00.000Z', 'Due Tue 1 Dec, 23:59', false],
  ])('%s', (_label, inputLateAfter, expectedText, expectedIsSoon) => {
    const actualLateTime = formatLateTime(inputLateAfter, inputNow);

    expect(actualLateTime).toMatchObject({
      text: expectedText,
      isSoon: expectedIsSoon,
    });
  });

  test.each([
    ['later today', '2026-12-17T16:59:00.000Z', 'Today, 23:59', false],
    ['earlier today', '2026-12-17T02:00:00.000Z', 'Today, 09:00', true],
    ['tomorrow', '2026-12-18T16:59:00.000Z', 'Tomorrow, 23:59', false],
    ['a past day', '2026-12-01T16:59:00.000Z', 'Tue 1 Dec, 23:59', true],
    ['exactly now', '2026-12-17T10:00:00.000Z', 'Today, 17:00', false],
  ])(
    'gives the time on its own and whether it passed: %s',
    (_label, inputLateAfter, expectedTime, expectedIsPast) => {
      const actualLateTime = formatLateTime(inputLateAfter, inputNow);

      expect(actualLateTime.time).toBe(expectedTime);
      expect(actualLateTime.isPast).toBe(expectedIsPast);
    },
  );
});
