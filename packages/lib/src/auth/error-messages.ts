import { isKnownErrorCode, type KnownErrorCode } from '../api/error-codes.ts';

/** User-facing text for each code. The `Record` makes TypeScript require every code. Switch on the code, never on the API's message text. */
const ERROR_MESSAGES: Readonly<Record<KnownErrorCode, string>> = {
  NOT_SIGNED_IN: 'You are signed out. Sign in again.',
  CREDENTIAL_SETUP_REQUIRED: 'Choose a username and password first.',
  INVALID_CREDENTIALS: 'Wrong username or password.',
  TOO_MANY_ATTEMPTS: 'Too many sign-in tries. Wait and try again.',
  USERNAME_TAKEN: 'That username is taken. Choose another.',
  SETUP_ALREADY_DONE: 'Your username and password are already set.',
  RECENT_GOOGLE_SIGN_IN_REQUIRED:
    'The 10 minutes to reset your password have passed. Sign in with your university account again.',
  LOGIN_EXPIRED: 'Your sign-in expired or was cancelled. Try again.',
  EMAIL_NOT_VERIFIED: 'Google has not verified this email address.',
  DOMAIN_NOT_ALLOWED:
    'Sign in with your university account (@email.kmutnb.ac.th or @kmutnb.ac.th).',
  FORBIDDEN: 'You are not allowed to do this.',
  CLASSROOM_NOT_FOUND: 'Classroom not found.',
  GRADING_SETTINGS_INVALID:
    'These points and targets do not fit the grading mode. Check them and try again.',
  OPTIONAL_PROBLEMS_ASSIGNED:
    'A Classroom with Optional Problems assigned cannot be All-mandatory.',
  NOT_A_TEACHER: 'Only a Teacher can be added.',
  NOT_A_CLASSROOM_TEACHER: 'That person does not teach this Classroom.',
  ALREADY_CLASSROOM_TEACHER: 'That person already teaches this Classroom.',
  OWNER_CANNOT_BE_REMOVED: 'The Classroom owner cannot be removed or leave.',
  SECTION_NOT_FOUND: 'Section not found.',
  STUDENT_NOT_FOUND: 'Student not found.',
  JOIN_CODE_INVALID:
    'That code does not match any Section. Check it and try again.',
  JOINING_CLOSED: 'Joining is closed for this Section. Ask your teacher.',
  CLASSROOM_CLOSED: 'This Classroom is closed.',
  ALREADY_ENROLLED: 'You are already in this Classroom.',
  CLASSROOM_NOT_EMPTY: 'A Classroom with Students cannot be deleted.',
  SECTION_NOT_EMPTY: 'A Section with Students cannot be deleted.',
  PROBLEM_NOT_FOUND: 'Problem not found.',
  LATE_SUBMISSIONS_CLOSED: 'Late Submissions are closed for this Problem.',
  FILE_TYPE_NOT_ALLOWED: "This file is not in your Classroom's language.",
  FILE_TOO_LARGE: 'This file is over 64 KB.',
  JAVA_MAIN_CLASS_MISSING: 'Your file has no public class Main.',
  SUBMISSION_IN_PROGRESS: 'Wait for your last Submission to finish judging.',
  SUBMISSION_NOT_FOUND: 'Submission not found.',
};

const FALLBACK_MESSAGE = 'Something went wrong. Try again.';

/** Text to show for an API error `code` (or `?error=`); a general message for anything unknown. */
export function getErrorMessage(code: string | null | undefined): string {
  return isKnownErrorCode(code) ? ERROR_MESSAGES[code] : FALLBACK_MESSAGE;
}
