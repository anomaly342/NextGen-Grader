import { describe, expect, test } from 'bun:test';
import { formatDateTime } from './date-time.ts';

describe('formatDateTime', () => {
  test.each([
    ['2026-12-18T14:42:00.000Z', 'Fri 18 Dec, 21:42'],
    // Already the next day in Bangkok.
    ['2026-12-31T17:05:00.000Z', 'Fri 1 Jan, 00:05'],
  ])('%s', (inputTime, expectedText) => {
    expect(formatDateTime(inputTime)).toBe(expectedText);
  });
});
