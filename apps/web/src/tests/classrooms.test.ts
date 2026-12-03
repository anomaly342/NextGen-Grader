import { describe, expect, test } from 'bun:test';
import { resolveClassroomsSettings } from '@/lib/classrooms';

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
