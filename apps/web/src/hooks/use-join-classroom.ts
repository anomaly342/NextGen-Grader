'use client';

import { ApiError } from '@repo/lib/api/api-error';
import { apiRequest } from '@repo/lib/api/browser-client';
import type { ModelRow } from '@repo/prisma';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { getSectionPath } from '@/lib/section-path';
import { CLASSROOMS_QUERY_KEY } from './use-classrooms';

/** Response of `POST /classrooms/join`: where the Student is now. */
interface JoinedClassroom {
  readonly classroomId: ModelRow<'Enrollment'>['classroomId'];
  readonly sectionNumber: ModelRow<'Section'>['number'];
}

/**
 * Join a Classroom with a Join code. `joinClassroom(joinCode, { onError })`
 * sends `{ joinCode }` to `POST /classrooms/join` and, on success, invalidates
 * every My Classrooms query and opens the Student's Section page. `isBusy`
 * stays true while sending and after success until the Section page opens.
 */
export function useJoinClassroom() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { mutate, isPending, isSuccess, isError, error, reset } = useMutation<
    JoinedClassroom,
    ApiError,
    ModelRow<'Section'>['joinCode']
  >({
    mutationFn: (joinCode) =>
      apiRequest<JoinedClassroom>('/classrooms/join', {
        method: 'POST',
        body: { joinCode },
      }),
    onSuccess: ({ classroomId, sectionNumber }) => {
      void queryClient.invalidateQueries({ queryKey: CLASSROOMS_QUERY_KEY });
      router.push(
        getSectionPath({ id: classroomId, sectionNumber }, 'overview'),
      );
    },
  });

  return {
    joinClassroom: mutate,
    isBusy: isPending || isSuccess,
    isSuccess,
    isError,
    error: error instanceof ApiError ? error.code : null,
    reset,
  };
}
