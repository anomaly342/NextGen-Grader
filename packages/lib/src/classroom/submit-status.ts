import { API_ERROR_CODE } from '../api/error-codes.ts';

/**
 * Whether a Student can submit to a Problem now, whatever the file. Each value
 * but `OPEN` is the error code a Submission is refused with.
 */
export const SUBMIT_STATUS = {
  OPEN: 'OPEN',
  CLASSROOM_CLOSED: API_ERROR_CODE.CLASSROOM_CLOSED,
  LATE_SUBMISSIONS_CLOSED: API_ERROR_CODE.LATE_SUBMISSIONS_CLOSED,
} as const;

/** One of `SUBMIT_STATUS`. */
export type SubmitStatus = (typeof SUBMIT_STATUS)[keyof typeof SUBMIT_STATUS];
