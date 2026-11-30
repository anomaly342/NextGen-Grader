/**
 * Every `code` the API puts in an error body outside sign-in. Kept apart from
 * `AUTH_ERROR_CODE` so `isAuthErrorCode` and the browser client's auth
 * redirects never treat these as auth errors.
 */
export const API_ERROR_CODE = {
  FORBIDDEN: 'FORBIDDEN',
  CLASSROOM_NOT_FOUND: 'CLASSROOM_NOT_FOUND',
  GRADING_SETTINGS_INVALID: 'GRADING_SETTINGS_INVALID',
  NOT_A_TEACHER: 'NOT_A_TEACHER',
  NOT_A_CLASSROOM_TEACHER: 'NOT_A_CLASSROOM_TEACHER',
  ALREADY_CLASSROOM_TEACHER: 'ALREADY_CLASSROOM_TEACHER',
  OWNER_CANNOT_BE_REMOVED: 'OWNER_CANNOT_BE_REMOVED',
  SECTION_NOT_FOUND: 'SECTION_NOT_FOUND',
} as const;
