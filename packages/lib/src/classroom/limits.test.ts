import { describe, expect, it } from 'bun:test';
import { formatLimits } from './limits.ts';

describe('formatLimits', () => {
  it.each([
    [1000, 256, ['1 s', '256 MB']],
    [1500, null, ['1.5 s']],
    [null, 512, ['512 MB']],
    [null, null, []],
  ])('%p ms and %p MB', (timeLimitMs, memoryLimitMb, expectedLimits) => {
    expect(formatLimits(timeLimitMs, memoryLimitMb)).toEqual(expectedLimits);
  });
});
