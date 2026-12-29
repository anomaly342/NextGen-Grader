/**
 * The API is closing, so it judges nothing more. This says nothing about the
 * Submission, which stays in progress and is judged again from the start.
 */
export class WorkersClosedError extends Error {
  constructor() {
    super('The API is closing; the Submission will be judged again');
  }
}
