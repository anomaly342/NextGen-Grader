import { describe, expect, test } from 'bun:test';
import {
  getAcademicYearError,
  getClassroomNameError,
  getCourseCodeError,
  getMandatoryPointsError,
  getOptionalAmountError,
} from './classroom-rules.ts';

describe('getCourseCodeError', () => {
  test('rejects an empty or blank course code', () => {
    expect(getCourseCodeError('')).toBe('Enter a course code.');
    expect(getCourseCodeError('   ')).toBe('Enter a course code.');
  });

  test('accepts 1–20 characters, not counting the spaces around them', () => {
    expect(getCourseCodeError('A')).toBeUndefined();
    expect(getCourseCodeError('010123120')).toBeUndefined();
    expect(getCourseCodeError(`  ${'A'.repeat(20)} `)).toBeUndefined();
    expect(getCourseCodeError('A'.repeat(21))).toBe(
      'Use at most 20 characters.',
    );
    // Spaces inside the code count.
    expect(getCourseCodeError(`A${' '.repeat(19)}B`)).toBe(
      'Use at most 20 characters.',
    );
  });
});

describe('getClassroomNameError', () => {
  test('rejects an empty or blank name and accepts any other', () => {
    expect(getClassroomNameError('')).toBe('Enter a name.');
    expect(getClassroomNameError('   ')).toBe('Enter a name.');
    expect(getClassroomNameError('การเขียนโปรแกรม 1')).toBeUndefined();
  });
});

describe('getAcademicYearError', () => {
  test('accepts a whole number from 1 to 9999', () => {
    const message = 'Use a whole number from 1 to 9999.';
    expect(getAcademicYearError(2569)).toBeUndefined();
    expect(getAcademicYearError(1)).toBeUndefined();
    expect(getAcademicYearError(9999)).toBeUndefined();
    expect(getAcademicYearError(0)).toBe(message);
    expect(getAcademicYearError(10000)).toBe(message);
    expect(getAcademicYearError(2569.5)).toBe(message);
    expect(getAcademicYearError(null)).toBe('Enter the academic year.');
  });
});

describe('getMandatoryPointsError', () => {
  test('accepts a whole number from 1 to the largest int4', () => {
    const message = 'Use a whole number from 1 to 2147483647.';
    expect(getMandatoryPointsError(15)).toBeUndefined();
    expect(getMandatoryPointsError(1)).toBeUndefined();
    expect(getMandatoryPointsError(2147483647)).toBeUndefined();
    expect(getMandatoryPointsError(0)).toBe(message);
    expect(getMandatoryPointsError(2147483648)).toBe(message);
    expect(getMandatoryPointsError(1.5)).toBe(message);
    expect(getMandatoryPointsError(null)).toBe('Enter the Mandatory points.');
  });
});

describe('getOptionalAmountError', () => {
  test('All-mandatory takes no Optional points and no Optional target', () => {
    expect(
      getOptionalAmountError(null, 'ALL_MANDATORY', 'Optional points'),
    ).toBeUndefined();
    expect(getOptionalAmountError(5, 'ALL_MANDATORY', 'Optional points')).toBe(
      'All-mandatory takes no Optional points.',
    );
    expect(
      getOptionalAmountError(300, 'ALL_MANDATORY', 'Optional target'),
    ).toBe('All-mandatory takes no Optional target.');
  });

  test.each(['MANDATORY_AND_OPTIONAL', 'MANDATORY_AND_BONUS'] as const)(
    '%s needs a whole number from 1 to the largest int4',
    (gradingMode) => {
      const message = 'Use a whole number from 1 to 2147483647.';
      expect(getOptionalAmountError(null, gradingMode, 'Optional points')).toBe(
        'Enter the Optional points.',
      );
      expect(getOptionalAmountError(null, gradingMode, 'Optional target')).toBe(
        'Enter the Optional target.',
      );
      expect(
        getOptionalAmountError(300, gradingMode, 'Optional target'),
      ).toBeUndefined();
      expect(getOptionalAmountError(0, gradingMode, 'Optional points')).toBe(
        message,
      );
      expect(
        getOptionalAmountError(2147483648, gradingMode, 'Optional target'),
      ).toBe(message);
    },
  );
});
