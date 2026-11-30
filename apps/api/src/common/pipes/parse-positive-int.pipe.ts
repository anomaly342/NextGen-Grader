import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { PG_INT4_MAX } from '@/prisma/prisma.constants';

/**
 * Parses a path id or number: 1 to the largest `int4`, digits only; anything
 * else is 400. Nest's own ParseIntPipe has no upper limit, so a larger id
 * reaches Postgres and fails as a 500.
 */
@Injectable()
export class ParsePositiveIntPipe implements PipeTransform<string, number> {
  /** The number in `value`, or 400 when it is not one a row can have. */
  transform(value: string): number {
    const parsed = Number(value);
    if (!/^\d+$/.test(value) || parsed < 1 || parsed > PG_INT4_MAX) {
      throw new BadRequestException(
        `Expected a whole number from 1 to ${PG_INT4_MAX}`,
      );
    }
    return parsed;
  }
}
