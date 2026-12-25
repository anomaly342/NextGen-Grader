import {
  CreateBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createHash } from 'node:crypto';
import {
  E2E_S3_ACCESS_KEY_ID,
  E2E_S3_BUCKET,
  E2E_S3_ENDPOINT,
  E2E_S3_SECRET_ACCESS_KEY,
} from './e2e-env.constants';

/**
 * Puts a statement PDF in the e2e bucket as a Teacher's upload would
 * (ADR 0009), making the bucket the first time, and returns its SHA-1. The key
 * comes from the bytes, so files left by earlier runs do no harm.
 */
export async function storeStatementPdf(bytes: Uint8Array): Promise<string> {
  const s3Client = new S3Client({
    endpoint: E2E_S3_ENDPOINT,
    region: 'us-east-1', // required by the SDK; RustFS ignores it
    forcePathStyle: true,
    maxAttempts: 10, // RustFS has no health check, so it may still be starting
    credentials: {
      accessKeyId: E2E_S3_ACCESS_KEY_ID,
      secretAccessKey: E2E_S3_SECRET_ACCESS_KEY,
    },
  });
  try {
    await s3Client.send(new CreateBucketCommand({ Bucket: E2E_S3_BUCKET }));
  } catch (err) {
    const { name } = err as Error;
    if (!name.startsWith('BucketAlready')) throw err;
  }
  const sha1 = createHash('sha1').update(bytes).digest('hex');
  await s3Client.send(
    new PutObjectCommand({
      Bucket: E2E_S3_BUCKET,
      Key: `statements/${sha1}.pdf`,
      Body: bytes,
      ContentType: 'application/pdf',
    }),
  );
  s3Client.destroy();
  return sha1;
}
