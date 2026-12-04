'use client';

import { apiRequest } from '@repo/lib/api/browser-client';
import type { PageOfList } from '@repo/lib/url/page-number';
import type { ModelRow } from '@repo/prisma';
import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';
import type { ClassroomsQuery } from '@/lib/classrooms';

/** Prefix of every My Classrooms query key, used to invalidate the list after joining. */
export const CLASSROOMS_QUERY_KEY = ['classrooms'] as const;

/** One Classroom in a Student's My Classrooms. */
export type ClassroomListItem = Pick<
  ModelRow<'Classroom'>,
  'id' | 'courseCode' | 'name' | 'academicYear' | 'semester' | 'language'
> & {
  /** ISO UTC; null = open. */
  readonly closedAt: string | null;
  /** The Student's own Section. */
  readonly sectionNumber: ModelRow<'Section'>['number'];
};

/** One page of My Classrooms, with the query it answers. */
export interface ClassroomsPage extends PageOfList {
  readonly items: readonly ClassroomListItem[];
  readonly query: ClassroomsQuery;
}

/**
 * One page of the Student's Classrooms (`GET /classrooms`) for `query`;
 * nothing is requested while `query` is null.
 *
 * - While a changed `query` loads, `data` is the previous page
 *   (`isPlaceholderData`); its `query` says which one it answers.
 * - `isLoadingError`: the first load for `query` failed; `refetch` fetches it again.
 */
export function useClassrooms(query: ClassroomsQuery | null) {
  const { data, isPlaceholderData, isLoadingError, refetch } = useQuery({
    queryKey: [...CLASSROOMS_QUERY_KEY, query],
    queryFn:
      query === null
        ? skipToken
        : async ({ signal }): Promise<ClassroomsPage> => {
            const page = await apiRequest<Omit<ClassroomsPage, 'query'>>(
              `/classrooms?${new URLSearchParams({
                sort: query.sort,
                order: query.order,
                includeClosed: String(query.includeClosed),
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
