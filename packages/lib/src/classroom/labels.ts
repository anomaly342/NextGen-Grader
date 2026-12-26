import type { Language, ModelRow, Semester } from '@repo/prisma';

const LANGUAGE_LABELS: Readonly<Record<Language, string>> = {
  C11: 'C11',
  CPP17: 'C++17',
  JAVA: 'Java',
  PYTHON3: 'Python 3',
};

const SHORT_LANGUAGE_LABELS: Readonly<Record<Language, string>> = {
  C11: 'C',
  CPP17: 'C++',
  JAVA: 'Java',
  PYTHON3: 'Py',
};

/** A Classroom's language as it fits a small badge: "C++", "Py". */
export function getShortLanguageLabel(language: Language): string {
  return SHORT_LANGUAGE_LABELS[language];
}

/** A Classroom's language with its version: "C++17", "Python 3". */
export function getLanguageLabel(language: Language): string {
  return LANGUAGE_LABELS[language];
}

const SEMESTER_LABELS: Readonly<Record<Semester, string>> = {
  FIRST: '1',
  SECOND: '2',
  SUMMER: 'Summer',
};

/** A Classroom's term the way the university writes it: "1/2569", "Summer/2569". */
export function getTermLabel(
  academicYear: ModelRow<'Classroom'>['academicYear'],
  semester: Semester,
): string {
  return `${SEMESTER_LABELS[semester]}/${academicYear}`;
}
