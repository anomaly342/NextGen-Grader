import type { ModelRow } from '@repo/prisma';

/** The tabs of the Section page in order, each its own route under the Section. The proxy's URL pattern is built from it. */
export const SECTION_TABS = [
  'overview',
  'problems',
  'grades',
  'people',
] as const;

/** One of `SECTION_TABS`. */
export type SectionTab = (typeof SECTION_TABS)[number];

/** The path of a tab of the Student's own Section page in a Classroom. */
export function getSectionPath(
  {
    id,
    sectionNumber,
  }: {
    readonly id: ModelRow<'Classroom'>['id'];
    readonly sectionNumber: ModelRow<'Section'>['number'];
  },
  tab: SectionTab,
): string {
  return `/classrooms/${id}/sections/${sectionNumber}/${tab}`;
}
