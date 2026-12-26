/** Where one CMS Worker listens for RPC (one process per port in the judge VM). */
export interface JudgeWorker {
  readonly host: string;
  readonly port: number;
}
