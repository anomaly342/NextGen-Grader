import { describe, expect, test } from 'bun:test';
import { parsePathId } from './parse-path-id.ts';

describe('parsePathId', () => {
  test('reads a whole number from 1 to the largest int4', () => {
    expect(parsePathId('1')).toBe(1);
    expect(parsePathId('2147483647')).toBe(2147483647);
  });

  test.each(['0', '2147483648', '-1', '1.5', '1e3', ' 1', '', 'abc'])(
    'refuses %p',
    (inputText) => {
      expect(parsePathId(inputText)).toBeNull();
    },
  );
});
