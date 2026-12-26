import { describe, expect, test } from 'bun:test';
import {
  getLanguageLabel,
  getShortLanguageLabel,
  getTermLabel,
} from './labels.ts';

describe('getShortLanguageLabel', () => {
  test('writes the language as it fits a small badge', () => {
    expect(getShortLanguageLabel('C11')).toBe('C');
    expect(getShortLanguageLabel('CPP17')).toBe('C++');
    expect(getShortLanguageLabel('JAVA')).toBe('Java');
    expect(getShortLanguageLabel('PYTHON3')).toBe('Py');
  });
});

describe('getLanguageLabel', () => {
  test('writes the language with its version', () => {
    expect(getLanguageLabel('C11')).toBe('C11');
    expect(getLanguageLabel('CPP17')).toBe('C++17');
    expect(getLanguageLabel('JAVA')).toBe('Java');
    expect(getLanguageLabel('PYTHON3')).toBe('Python 3');
  });
});

describe('getTermLabel', () => {
  test('writes the semester, then the academic year', () => {
    expect(getTermLabel(2569, 'FIRST')).toBe('1/2569');
    expect(getTermLabel(2569, 'SECOND')).toBe('2/2569');
    expect(getTermLabel(2569, 'SUMMER')).toBe('Summer/2569');
  });
});
