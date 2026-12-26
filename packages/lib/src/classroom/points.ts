/** Points may be fractions after a late penalty; shown with at most two decimals. */
const POINTS_FORMAT = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 2,
});

/** Writes points as shown to a Student: `33.33`, `100`. */
export function formatPoints(points: number): string {
  return POINTS_FORMAT.format(points);
}
