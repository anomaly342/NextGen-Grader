import { describe, expect, test } from 'bun:test';
import { formatMemory, formatRunTime } from './run-usage.ts';

describe('formatMemory', () => {
  test.each([
    [0, '0 MB'],
    [3277, '3.2 MB'],
    [262_144, '256 MB'],
  ])('%d KB', (inputKb, expectedText) => {
    expect(formatMemory(inputKb)).toBe(expectedText);
  });
});

describe('formatRunTime', () => {
  test.each([
    [0, '0 ms'],
    [999, '999 ms'],
    [1000, '1 s'],
    [1540, '1.5 s'],
    [3000, '3 s'],
  ])('%d ms', (inputMs, expectedText) => {
    expect(formatRunTime(inputMs)).toBe(expectedText);
  });
});
