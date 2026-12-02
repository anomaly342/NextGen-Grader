'use client';

import { apiRequest } from '@repo/lib/api/browser-client';
import type { ModelRow } from '@repo/prisma';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { MyClassroomsQuery } from '@/lib/my-classrooms';
import type { PageOfList } from '@/lib/page-number';

/** One Classroom in a Student's My Classrooms. */
export type MyClassroom = Pick<
  ModelRow<'Classroom'>,
  'id' | 'courseCode' | 'name' | 'academicYear' | 'semester' | 'language'
> & {
  /** ISO UTC; null = open. */
  readonly closedAt: string | null;
  /** The Student's own Section. */
  readonly sectionNumber: ModelRow<'Section'>['number'];
};

/** One page of My Classrooms, with the query it answers. */
export interface MyClassroomsPage extends PageOfList {
  readonly items: readonly MyClassroom[];
  readonly query: MyClassroomsQuery;
}

/**
 * One page of the Student's Classrooms (`GET /classrooms`) for `query`.
 *
 * - While a changed `query` loads, `data` is the previous page
 *   (`isPlaceholderData`); its `query` says which one it answers.
 * - `isLoadingError`: the first load for `query` failed; `refetch` fetches it again.
 */
export function useMyClassrooms(query: MyClassroomsQuery) {
  const { data, isPlaceholderData, isLoadingError, refetch } = useQuery({
    queryKey: ['classrooms', query],
    queryFn: async ({ signal }): Promise<MyClassroomsPage> => {
      const page = await apiRequest<Omit<MyClassroomsPage, 'query'>>(
        `/classrooms?${new URLSearchParams({
          sort: query.sort,
          order: query.order,
          pageSize: String(query.pageSize),
          page: String(query.page),
        }).toString()}`,
        { signal },
      );
      return { ...page, query };
    },
    placeholderData: keepPreviousData,
  });

  return {
    data,
    isPlaceholderData,
    isLoadingError,
    refetch,
  };
}
