/** A CMS RPC reply: `__error` is null on success. */
export interface CmsRpcReply {
  readonly __id: string;
  readonly __data: unknown;
  readonly __error: string | null;
}
