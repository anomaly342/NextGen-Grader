/**
 * A Worker did not answer a call: it could not be reached, the connection was
 * lost, or no reply arrived in time.
 */
export class CmsNoAnswerError extends Error {
  /** `wasSent` is false when the API never connected, so the Worker got nothing. */
  constructor(
    message: string,
    readonly wasSent: boolean,
  ) {
    super(message);
  }
}
