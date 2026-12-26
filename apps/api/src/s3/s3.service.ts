import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import type { Readable } from 'node:stream';
import type { StoredFile } from './interfaces';

/**
 * Teacher uploads in the S3-compatible file store (RustFS, ADR 0009), read
 * from `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and
 * `S3_SECRET_ACCESS_KEY`.
 */
@Injectable()
export class S3Service implements OnModuleDestroy {
  private readonly s3Client = new S3Client({
    endpoint: process.env['S3_ENDPOINT']!,
    region: 'us-east-1', // required by the SDK; RustFS ignores it
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env['S3_ACCESS_KEY_ID']!,
      secretAccessKey: process.env['S3_SECRET_ACCESS_KEY']!,
    },
  });

  /** Opens the file at `key`, whatever its kind; the caller knows its own keys and checks access. */
  async openFile(key: string): Promise<StoredFile> {
    const { Body, ContentLength } = await this.s3Client.send(
      new GetObjectCommand({ Bucket: process.env['S3_BUCKET'], Key: key }),
    );
    // In Node the SDK's body is always a Readable.
    return { stream: Body as Readable, length: ContentLength };
  }

  /** Closes the client's connections when Nest shuts down. */
  onModuleDestroy(): void {
    this.s3Client.destroy();
  }
}
