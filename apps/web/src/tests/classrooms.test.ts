import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { describe, expect, test } from 'bun:test';
import {
  isJoinFieldErrorCode,
  normalizeJoinCode,
  resolveClassroomsSettings,
} from '@/lib/classrooms';

describe('resolveClassroomsSettings', () => {
  test('takes every setting the URL has over the saved one', () => {
    const inputUrlSettings = {
      sort: 'name',
      order: 'asc',
      includeClosed: false,
      pageSize: 50,
    } as const;
    const inputSaved = {
      sort: 'courseCode',
      order: 'desc',
      includeClosed: 'true',
      pageSize: '20',
    };

    const actualSettings = resolveClassroomsSettings(
      inputUrlSettings,
      inputSaved,
    );

    expect(actualSettings).toEqual({
      sort: 'name',
      order: 'asc',
      includeClosed: false,
      pageSize: 50,
    });
  });

  test('takes the saved value of each setting the URL lacks', () => {
    const inputUrlSettings = {
      sort: 'name',
      order: null,
      includeClosed: null,
      pageSize: null,
    } as const;
    const inputSaved = {
      sort: 'courseCode',
      order: 'asc',
      includeClosed: 'false',
      pageSize: '100',
    };

    const actualSettings = resolveClassroomsSettings(
      inputUrlSettings,
      inputSaved,
    );

    expect(actualSettings).toEqual({
      sort: 'name',
      order: 'asc',
      includeClosed: false,
      pageSize: 100,
    });
  });

  test.each([
    { sort: 'createdAt', order: 'up', includeClosed: 'yes', pageSize: '30' },
    { sort: 7, order: [], includeClosed: false, pageSize: 20 },
    {},
  ])('ignores the invalid saved settings %p', (inputSaved) => {
    const inputUrlSettings = {
      sort: null,
      order: null,
      includeClosed: null,
      pageSize: null,
    } as const;

    const actualSettings = resolveClassroomsSettings(
      inputUrlSettings,
      inputSaved,
    );

    expect(actualSettings).toEqual({
      sort: 'term',
      order: 'desc',
      includeClosed: true,
      pageSize: 10,
    });
  });
});

describe('normalizeJoinCode', () => {
  test('removes whitespace and converts letters to uppercase', () => {
    expect(normalizeJoinCode(' k 7m\t2q\n ')).toBe('K7M2Q');
  });

  test('caps at five characters while leaving non-alphanumeric characters for the API', () => {
    expect(normalizeJoinCode(' a!@-z99 ')).toBe('A!@-Z');
  });
});

describe('isJoinFieldErrorCode', () => {
  test.each([
    API_ERROR_CODE.JOIN_CODE_INVALID,
    API_ERROR_CODE.JOINING_CLOSED,
    API_ERROR_CODE.CLASSROOM_CLOSED,
    API_ERROR_CODE.ALREADY_ENROLLED,
  ])('treats %s as a Join code field error', (code) => {
    expect(isJoinFieldErrorCode(code)).toBe(true);
  });

  test.each([
    null,
    API_ERROR_CODE.FORBIDDEN,
    API_ERROR_CODE.CLASSROOM_NOT_FOUND,
    AUTH_ERROR_CODE.NOT_SIGNED_IN,
  ])('treats %p as a general form error', (code) => {
    expect(isJoinFieldErrorCode(code)).toBe(false);
  });
});
