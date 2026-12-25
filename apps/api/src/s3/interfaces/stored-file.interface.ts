import type { Readable } from 'node:stream';

/** A file opened for reading, with its size in bytes when the store gives it. */
export interface StoredFile {
  readonly stream: Readable;
  readonly length: number | undefined;
}
