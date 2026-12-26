/** The points `weight` is worth: its share of `maxScore`, 0 when no test case weighs anything. */
export function getPoints(
  maxScore: number,
  weight: number,
  totalWeight: number,
): number {
  return totalWeight ? (maxScore * weight) / totalWeight : 0;
}
