'use client';

import { PageError } from '@/components/common/page-error';

/** Shown when `/classrooms` fails to render; `retry` renders it again. */
export default function ClassroomsError({ retry }: { retry: () => void }) {
  return <PageError title="The Classrooms page did not load" retry={retry} />;
}
