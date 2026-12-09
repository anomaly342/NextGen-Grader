import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import { createE2eApp } from './support/e2e-app.util';
import type { E2eApp } from './support/interfaces/e2e-app.interface';

/** Not valid UTF-8, with a CR LF in the middle: the bytes must come back untouched. */
const BINARY_BYTES = new Uint8Array([0x00, 0xff, 0x0d, 0x0a, 0x80]);

/** SHA-1 of BINARY_BYTES, from `sha1sum`. */
const BINARY_DIGEST = '46524286f74a6bcf9841c8153d7498c40b257793';

describe('FsObjectsService (e2e)', () => {
  let e2e: E2eApp;
  let fsObjectsService: FsObjectsService;

  beforeAll(async () => {
    e2e = await createE2eApp();
    fsObjectsService = e2e.app.get(FsObjectsService);
  });

  beforeEach(async () => {
    await e2e.resetState();
  });

  afterAll(async () => {
    await e2e.close();
  });

  it('stores bytes under their SHA-1 and reads them back', async () => {
    // Given bytes that are not text

    // When they are stored, then read by the digest returned
    const actualDigest = await fsObjectsService.store(BINARY_BYTES, 'binary');
    const actualBytes = await fsObjectsService.read(actualDigest);

    // Then the digest is their SHA-1 and the same bytes come back
    expect(actualDigest).toBe(BINARY_DIGEST);
    expect(actualBytes).toEqual(BINARY_BYTES);
  });

  it('keeps one row when the same bytes are stored twice', async () => {
    // Given bytes already stored
    await fsObjectsService.store(BINARY_BYTES, 'first');

    // When the same bytes are stored again
    await fsObjectsService.store(BINARY_BYTES, 'second');

    // Then there is still one row, the first
    const actualRows = await e2e.app
      .get(PrismaService)
      .FsObject.select('digest', 'description')
      .all();
    expect(actualRows).toEqual([
      { digest: BINARY_DIGEST, description: 'first' },
    ]);
  });
});
