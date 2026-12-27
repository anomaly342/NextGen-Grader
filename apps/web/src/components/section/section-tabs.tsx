'use client';

import type { ModelRow } from '@repo/prisma';
import { Tabs, TabsList, TabsTrigger } from '@repo/ui/tabs';
import Link from 'next/link';
import { useSelectedLayoutSegment } from 'next/navigation';
import {
  getSectionPath,
  SECTION_TABS,
  type SectionTab,
} from '@/lib/section-path';

/** Each Section tab's label; a new tab in `SECTION_TABS` must get one here. */
const TAB_LABELS = {
  overview: 'Overview',
  problems: 'Problems',
  grades: 'Grades',
  people: 'People',
} as const satisfies Record<SectionTab, string>;

/**
 * The Section page's tabs. Each is a link to its own route, which loads that
 * tab's content; the tab in the URL is the selected one.
 */
export function SectionTabs({
  classroom,
}: {
  classroom: {
    readonly id: ModelRow<'Classroom'>['id'];
    readonly sectionNumber: ModelRow<'Section'>['number'];
  };
}) {
  const currentTab = useSelectedLayoutSegment();

  return (
    <Tabs value={currentTab}>
      <TabsList
        variant="line"
        aria-label="Section"
        className="w-full justify-start gap-2 border-b p-0 px-2 group-data-horizontal/tabs:h-auto md:px-6"
      >
        {SECTION_TABS.map((tab) => (
          <TabsTrigger
            key={tab}
            value={tab}
            nativeButton={false}
            render={<Link href={getSectionPath(classroom, tab)} />}
            className="text-muted-foreground data-active:text-foreground after:bg-primary min-h-13 flex-none px-2 pt-0.5 font-normal group-data-horizontal/tabs:after:bottom-0 data-active:font-medium"
          >
            {TAB_LABELS[tab]}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
