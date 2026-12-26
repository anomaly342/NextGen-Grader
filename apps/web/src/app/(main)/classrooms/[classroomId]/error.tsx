'use client';

import { PageError } from '@/components/common/page-error';

/** Shown when a Classroom's Section page fails to load for any reason but not-found; `retry` renders it again. */
export default function ClassroomError({ retry }: { retry: () => void }) {
  return <PageError title="Couldn't load this Section" retry={retry} />;
}
