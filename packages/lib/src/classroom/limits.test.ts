import { describe, expect, it } from 'bun:test';
import { formatLimits } from './limits.ts';

describe('formatLimits', () => {
  it.each([
    [1000, 256, { timeLimit: '1 s', memoryLimit: '256 MB' }],
    [1500, null, { timeLimit: '1.5 s', memoryLimit: null }],
    [null, 512, { timeLimit: null, memoryLimit: '512 MB' }],
    [null, null, { timeLimit: null, memoryLimit: null }],
  ])('%p ms and %p MB', (timeLimitMs, memoryLimitMb, expectedLimits) => {
    expect(formatLimits(timeLimitMs, memoryLimitMb)).toEqual(expectedLimits);
  });
});
