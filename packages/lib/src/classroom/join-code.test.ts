import { describe, expect, test } from 'bun:test';
import { normalizeJoinCode } from './join-code.ts';

describe('normalizeJoinCode', () => {
  test('removes whitespace inside and around the code', () => {
    expect(normalizeJoinCode(' K7M PQ\t\n')).toBe('K7MPQ');
  });

  test('converts letters to uppercase', () => {
    expect(normalizeJoinCode('k7mpq')).toBe('K7MPQ');
  });

  test('keeps every character past the fifth', () => {
    expect(normalizeJoinCode('k7mpqx')).toBe('K7MPQX');
  });
});
