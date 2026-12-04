import type { ModelRow } from '@repo/prisma';

/** The tabs of the Section page, each its own route under the Section. */
export type SectionTab = 'overview' | 'people';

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
