/** An RPC request sent to a Worker whose reply has not arrived yet. */
export interface PendingCmsCall {
  readonly resolve: (data: unknown) => void;
  readonly reject: (err: Error) => void;
  /** Rejects the call when the Worker takes too long to reply. */
  readonly timer: NodeJS.Timeout;
}
