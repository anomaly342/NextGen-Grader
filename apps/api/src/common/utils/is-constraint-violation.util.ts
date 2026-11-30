/** True if `error` is Postgres refusing a write under the unique constraint or foreign key named `constraintName`. */
export function isConstraintViolation(
  error: unknown,
  constraintName: string,
): boolean {
  const { constraint } = (error ?? {}) as Record<string, unknown>;
  return constraint === constraintName;
}
