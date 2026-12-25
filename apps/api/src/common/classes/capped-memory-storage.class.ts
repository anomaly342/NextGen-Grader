import type { StorageEngine } from 'multer';

/**
 * Multer storage that keeps at most `maxBytes` of a file in memory but reads
 * it to the end, so `file.size` is its full size. For a route whose other
 * checks come before the size one: Multer's own `limits.fileSize` answers 413
 * before the handler runs. `file.buffer` is whole only when `file.size` is
 * within `maxBytes`.
 */
export class CappedMemoryStorage implements StorageEngine {
  constructor(private readonly maxBytes: number) {}

  /** Reads the file to its end and gives Multer its first `maxBytes` and its full size. */
  _handleFile(
    ...[, file, callback]: Parameters<StorageEngine['_handleFile']>
  ): void {
    const chunks: Buffer[] = [];
    let size = 0;
    file.stream.on('data', (chunk: Buffer) => {
      if (size < this.maxBytes) {
        chunks.push(chunk.subarray(0, this.maxBytes - size));
      }
      size += chunk.length;
    });
    file.stream.on('end', () => {
      callback(null, { buffer: Buffer.concat(chunks), size });
    });
  }

  /** Nothing to clean up: the bytes go with the request. */
  _removeFile(
    ...[, , callback]: Parameters<StorageEngine['_removeFile']>
  ): void {
    callback(null);
  }
}
