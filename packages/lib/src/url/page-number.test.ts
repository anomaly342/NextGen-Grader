import { describe, expect, test } from 'bun:test';
import {
  getLastPage,
  getPageHref,
  getPageRange,
  getPageToMoveTo,
  parsePageNumber,
} from './page-number.ts';

describe('parsePageNumber', () => {
  test.each<[string | readonly string[] | undefined, number]>([
    ['1', 1],
    ['3', 3],
    ['2147483647', 2_147_483_647],
    ['2147483648', 2_147_483_647],
    [['4', '5'], 4],
    ['0', 1],
    ['-2', 1],
    ['1.5', 1],
    ['02', 1],
    [' 2', 1],
    ['abc', 1],
    ['', 1],
    [undefined, 1],
    [[], 1],
    [['bad', '2'], 1],
  ])('parses %p as %i', (inputPage, expectedPage) => {
    expect(parsePageNumber(inputPage)).toBe(expectedPage);
  });
});

describe('getLastPage', () => {
  test.each<[number, number, number]>([
    [0, 20, 1],
    [1, 20, 1],
    [20, 20, 1],
    [21, 20, 2],
    [40, 20, 2],
    [48, 20, 3],
  ])(
    'total %i with pageSize %i ends on page %i',
    (total, pageSize, expectedLastPage) => {
      expect(getLastPage(total, pageSize)).toBe(expectedLastPage);
    },
  );
});

describe('getPageToMoveTo', () => {
  test.each<[number, number, number, number | null]>([
    [1, 20, 0, null],
    [1, 20, 48, null],
    [3, 20, 48, null],
    [2, 20, 0, 1],
    [4, 20, 48, 3],
    [99, 20, 1, 1],
  ])(
    'page %i with pageSize %i and total %i moves to %p',
    (page, pageSize, total, expectedTarget) => {
      expect(getPageToMoveTo({ page, pageSize, total })).toBe(expectedTarget);
    },
  );
});

describe('getPageRange', () => {
  test.each<[number, number, number, { start: number; end: number }]>([
    [1, 20, 48, { start: 1, end: 20 }],
    [2, 20, 48, { start: 21, end: 40 }],
    [3, 20, 48, { start: 41, end: 48 }],
    [1, 20, 1, { start: 1, end: 1 }],
    [1, 20, 0, { start: 0, end: 0 }],
  ])(
    'page %i with pageSize %i and total %i spans %p',
    (page, pageSize, total, expectedRange) => {
      expect(getPageRange({ page, pageSize, total })).toEqual(expectedRange);
    },
  );
});

describe('getPageHref', () => {
  test.each<[string, number, string]>([
    ['/classrooms/5/sections/2/people', 1, '/classrooms/5/sections/2/people'],
    ['/classrooms/5/sections/2/people', 0, '/classrooms/5/sections/2/people'],
    [
      '/classrooms/5/sections/2/people',
      2,
      '/classrooms/5/sections/2/people?page=2',
    ],
  ])('builds %s page %i as %s', (basePath, page, expectedHref) => {
    expect(getPageHref(basePath, page)).toBe(expectedHref);
  });
});
