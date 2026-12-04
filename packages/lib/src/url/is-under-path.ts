/** Whether `pathname` is `path` or below it, by whole segments: `/classrooms-old` is not under `/classrooms`. */
export function isUnderPath(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}
