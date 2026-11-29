/** Postgres error for a unique-constraint violation. */
const PG_UNIQUE_VIOLATION = '23505';

/** True if `error` is Postgres refusing a duplicate under the unique constraint named `constraintName`. */
export function isUniqueViolation(
  error: unknown,
  constraintName: string,
): boolean {
  const { sqlState, constraint } = (error ?? {}) as Record<string, unknown>;
  return sqlState === PG_UNIQUE_VIOLATION && constraint === constraintName;
}
