import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { CutText } from '@repo/lib/submission/submission';
import { db, type Db, type ModelRow } from '@repo/prisma';

/**
 * Stores and reads file bytes in `fsobjects`, CMS's file table (ADR 0007):
 * each file is one Postgres large object, keyed by the SHA-1 hex of its bytes,
 * so the CMS Workers can read what the API stores and the other way round.
 * Uses the raw SQL lane: large objects have no ORM form.
 */
@Injectable()
export class FsObjectsService {
  /**
   * Stores `bytes` and returns their digest. Bytes already stored keep their
   * one row. `description` is free text for debugging. With `tx`, new bytes
   * are kept only if that transaction commits.
   */
  async store(
    bytes: Uint8Array,
    description: string,
    tx: Pick<Db, 'execute'> = db,
  ): Promise<ModelRow<'FsObject'>['digest']> {
    const digest = createHash('sha1').update(bytes).digest('hex');
    // NOT EXISTS skips creating a large object for bytes already stored;
    // ON CONFLICT covers two requests storing the same new bytes at once
    // (the loser leaves one unreferenced large object behind).
    await tx.execute(
      db.raw.sql`INSERT INTO fsobjects (digest, loid, description)
        SELECT ${digest}, lo_from_bytea(0, ${bytes}), ${description}
        WHERE NOT EXISTS (SELECT 1 FROM fsobjects WHERE digest = ${digest})
        ON CONFLICT (digest) DO NOTHING`
        .affectedCount()
        .build(),
    );
    return digest;
  }

  /** The bytes stored under `digest`. */
  async read(digest: ModelRow<'FsObject'>['digest']): Promise<Uint8Array> {
    const [row] = await db.query(
      db.raw
        .sql`SELECT lo_get(loid) AS bytes FROM fsobjects WHERE digest = ${digest}`
        .returnsRow({ bytes: 'pg/bytea@1' })
        .build(),
    );
    return row.bytes;
  }

  /** The file stored under `digest` as UTF-8 text, cut short after `maxBytes`; the rest is never read. */
  async readCutText(
    digest: ModelRow<'FsObject'>['digest'],
    maxBytes: number,
  ): Promise<CutText> {
    const [{ bytes }] = await db.query(
      db.raw
        .sql`SELECT lo_get(loid, 0, ${maxBytes + 1}) AS bytes FROM fsobjects WHERE digest = ${digest}`
        .returnsRow({ bytes: 'pg/bytea@1' })
        .build(),
    );
    const isCut = bytes.length > maxBytes;
    return {
      // `stream` drops a character the cut split instead of showing U+FFFD.
      text: new TextDecoder().decode(bytes.subarray(0, maxBytes), {
        stream: isCut,
      }),
      isCut,
    };
  }
}
