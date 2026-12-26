import { describe, expect, it } from 'bun:test';
import { formatFileSize, hasPublicMainClass } from './source-file.ts';

describe('formatFileSize', () => {
  it.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1024, '1 KB'],
    [3277, '3.2 KB'],
    [65_536, '64 KB'],
  ])('%i bytes', (inputBytes, expectedText) => {
    expect(formatFileSize(inputBytes)).toBe(expectedText);
  });
});

describe('hasPublicMainClass', () => {
  it.each([
    ['plain', 'public class Main {}', true],
    ['spread over lines', 'public\n  class\tMain\n{}', true],
    ['with a modifier', 'public final class Main {}', true],
    ['with the modifier first', 'final public class Main {}', true],
    ['not public', 'class Main {}', false],
    ['another name', 'public class Solution {}', false],
    ['a longer name', 'public class Main2 {}', false],
    ['a longer name with $', 'public class Main$1 {}', false],
    ['another case', 'public class main {}', false],
    ['an empty file', '', false],
  ])('%s', (_case, inputSource, expected) => {
    expect(hasPublicMainClass(inputSource)).toBe(expected);
  });

  it.each([
    ['a line comment', '// public class Main\nclass Foo {}', false],
    ['a block comment', '/*\n public class Main {}\n*/ class Foo {}', false],
    ['a string', 'class Foo { String s = "public class Main"; }', false],
    ['a comment inside it', 'public /* the entry */ class Main {}', true],
    [
      'comment marks inside strings',
      'class A { String s = "/*\\""; char c = \'"\'; } public class Main { String s = "*/"; }',
      true,
    ],
  ])('is not misled by %s', (_case, inputSource, expected) => {
    expect(hasPublicMainClass(inputSource)).toBe(expected);
  });
});
