import { isAuthErrorCode, type AuthErrorCode } from '../auth/error-codes.ts';

/**
 * Every `code` the API puts in an error body outside sign-in. Kept apart from
 * `AUTH_ERROR_CODE` so `isAuthErrorCode` and the browser client's auth
 * redirects never treat these as auth errors.
 */
export const API_ERROR_CODE = {
  FORBIDDEN: 'FORBIDDEN',
  CLASSROOM_NOT_FOUND: 'CLASSROOM_NOT_FOUND',
  GRADING_SETTINGS_INVALID: 'GRADING_SETTINGS_INVALID',
  OPTIONAL_PROBLEMS_ASSIGNED: 'OPTIONAL_PROBLEMS_ASSIGNED',
  NOT_A_TEACHER: 'NOT_A_TEACHER',
  NOT_A_CLASSROOM_TEACHER: 'NOT_A_CLASSROOM_TEACHER',
  ALREADY_CLASSROOM_TEACHER: 'ALREADY_CLASSROOM_TEACHER',
  OWNER_CANNOT_BE_REMOVED: 'OWNER_CANNOT_BE_REMOVED',
  SECTION_NOT_FOUND: 'SECTION_NOT_FOUND',
  STUDENT_NOT_FOUND: 'STUDENT_NOT_FOUND',
  JOIN_CODE_INVALID: 'JOIN_CODE_INVALID',
  JOINING_CLOSED: 'JOINING_CLOSED',
  CLASSROOM_CLOSED: 'CLASSROOM_CLOSED',
  ALREADY_ENROLLED: 'ALREADY_ENROLLED',
  CLASSROOM_NOT_EMPTY: 'CLASSROOM_NOT_EMPTY',
  SECTION_NOT_EMPTY: 'SECTION_NOT_EMPTY',
  PROBLEM_NOT_FOUND: 'PROBLEM_NOT_FOUND',
  LATE_SUBMISSIONS_CLOSED: 'LATE_SUBMISSIONS_CLOSED',
  FILE_TYPE_NOT_ALLOWED: 'FILE_TYPE_NOT_ALLOWED',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  JAVA_MAIN_CLASS_MISSING: 'JAVA_MAIN_CLASS_MISSING',
  SUBMISSION_IN_PROGRESS: 'SUBMISSION_IN_PROGRESS',
  SUBMISSION_NOT_FOUND: 'SUBMISSION_NOT_FOUND',
} as const;

/** A code from either table, `AUTH_ERROR_CODE` or `API_ERROR_CODE`. */
export type KnownErrorCode =
  AuthErrorCode | (typeof API_ERROR_CODE)[keyof typeof API_ERROR_CODE];

const API_ERROR_CODES: readonly string[] = Object.values(API_ERROR_CODE);

/** Whether `code` is in either table. Not a check for auth errors: that is `isAuthErrorCode`. */
export function isKnownErrorCode(code: unknown): code is KnownErrorCode {
  return (
    isAuthErrorCode(code) ||
    (typeof code === 'string' && API_ERROR_CODES.includes(code))
  );
}
