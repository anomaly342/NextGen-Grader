'use client';

import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/lib/utils';
import { NativeSelect, NativeSelectOption } from '@repo/ui/native-select';
import { CircleAlertIcon, SchoolIcon } from 'lucide-react';
import { useQueryStates } from 'nuqs';
import { useEffect, useId } from 'react';
import { ClassroomCard } from '@/components/classrooms/classroom-card';
import { ClassroomGridSkeleton } from '@/components/classrooms/classroom-grid-skeleton';
import { Pagination } from '@/components/common/pagination';
import {
  useMyClassrooms,
  type MyClassroomsPage,
} from '@/hooks/use-my-classrooms';
import {
  DEFAULT_PAGE_SIZE,
  MY_CLASSROOMS_URL_PARSERS,
  PAGE_SIZES,
  type MyClassroomsQuery,
} from '@/lib/my-classrooms';
import { getLastPage, getPageToMoveTo } from '@/lib/page-number';

/** shadcn's select is 32px tall; the repo's touch targets are 44px. */
const SELECT_SIZE_CLASS =
  '[&_select]:h-11 [&_select]:bg-card [&_select]:pr-9 [&_select]:pl-3.5';

const SORT_OPTIONS = [
  { sort: 'term', order: 'desc', label: 'Term, newest first' },
  { sort: 'term', order: 'asc', label: 'Term, oldest first' },
  { sort: 'courseCode', order: 'asc', label: 'Course code, A to Z' },
  { sort: 'courseCode', order: 'desc', label: 'Course code, Z to A' },
  { sort: 'name', order: 'asc', label: 'Name, A to Z' },
  { sort: 'name', order: 'desc', label: 'Name, Z to A' },
  { sort: 'joinedAt', order: 'desc', label: 'Date joined, newest first' },
  { sort: 'joinedAt', order: 'asc', label: 'Date joined, oldest first' },
] as const;

/** The Student's Classrooms as cards, with their sort, page size and pages. */
export function MyClassrooms() {
  const [query, setQuery] = useQueryStates(MY_CLASSROOMS_URL_PARSERS, {
    history: 'push',
  });
  const { data, isPlaceholderData, isLoadingError, refetch } =
    useMyClassrooms(query);
  const sortId = useId();
  const pageSizeId = useId();
  const pageToMoveTo = data ? getPageToMoveTo(data) : null;

  // A page past the end becomes the last page; replacing the history entry, so Back skips it.
  useEffect(() => {
    if (pageToMoveTo === null || isPlaceholderData) return;
    void setQuery({ page: pageToMoveTo }, { history: 'replace' });
  }, [pageToMoveTo, isPlaceholderData, setQuery]);

  if (isLoadingError) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center gap-2.5 px-6 py-12 text-center"
      >
        <span className="bg-destructive/10 text-destructive flex size-13 items-center justify-center rounded-full">
          <CircleAlertIcon aria-hidden className="size-6" />
        </span>
        <h2 className="mt-1 text-xl font-bold">
          Couldn’t load your Classrooms
        </h2>
        <p className="text-muted-foreground max-w-95 text-[15px] leading-5.5">
          Check your connection, then try again.
        </p>
        <Button
          variant="outline"
          className="border-input bg-card mt-2 h-11 px-4.5 text-[15px] font-bold"
          onClick={() => void refetch()}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (!data || pageToMoveTo !== null) return <ClassroomGridSkeleton />;
  if (data.total === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
        <span className="bg-sidebar-accent text-primary flex size-13 items-center justify-center rounded-full">
          <SchoolIcon aria-hidden className="size-6" />
        </span>
        <h2 className="mt-1 text-xl font-bold">No Classrooms yet</h2>
        <p className="text-muted-foreground max-w-90 text-[15px] leading-5.5">
          Ask your teacher for a Join code, then join your Section here.
        </p>
      </div>
    );
  }

  const lastPage = getLastPage(data.total, query.pageSize);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p role="status" className="text-muted-foreground text-sm font-medium">
          {getStatusText(data, query, isPlaceholderData)}
        </p>
        <div className="flex items-center gap-2.5">
          <label
            htmlFor={sortId}
            className="text-muted-foreground text-sm font-medium whitespace-nowrap"
          >
            Sort by
          </label>
          <NativeSelect
            id={sortId}
            className={SELECT_SIZE_CLASS}
            value={`${query.sort} ${query.order}`}
            onChange={(event) => {
              const { sort, order } = SORT_OPTIONS[event.target.selectedIndex]!;
              void setQuery({ sort, order, page: 1 });
            }}
          >
            {SORT_OPTIONS.map(({ sort, order, label }) => (
              <NativeSelectOption key={label} value={`${sort} ${order}`}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      </div>

      <ul
        aria-busy={isPlaceholderData}
        className={cn(
          'grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-4 transition-opacity',
          isPlaceholderData && 'opacity-60',
        )}
      >
        {data.items.map((classroom) => (
          <li key={classroom.id} className="flex">
            <ClassroomCard classroom={classroom} />
          </li>
        ))}
      </ul>

      {data.total > DEFAULT_PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex items-center gap-2.5">
            <label
              htmlFor={pageSizeId}
              className="text-muted-foreground text-sm font-medium whitespace-nowrap"
            >
              Per page
            </label>
            <NativeSelect
              id={pageSizeId}
              className={SELECT_SIZE_CLASS}
              value={query.pageSize}
              onChange={(event) =>
                void setQuery({
                  pageSize: PAGE_SIZES[event.target.selectedIndex]!,
                  page: 1,
                })
              }
            >
              {PAGE_SIZES.map((size) => (
                <NativeSelectOption key={size} value={size}>
                  {size}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <Pagination
            page={query.page}
            lastPage={lastPage}
            onPageChange={(page) => void setQuery({ page }, { scroll: true })}
          />
        </div>
      )}
    </>
  );
}

/** The line above the cards: the count and page, or what a changed list is waiting for. */
function getStatusText(
  data: MyClassroomsPage,
  query: MyClassroomsQuery,
  isPlaceholderData: boolean,
): string {
  if (isPlaceholderData) {
    const isSortChanged =
      data.query.sort !== query.sort || data.query.order !== query.order;
    return isSortChanged ? 'Sorting…' : 'Loading…';
  }
  const lastPage = getLastPage(data.total, data.pageSize);
  const count = `${data.total} ${data.total === 1 ? 'Classroom' : 'Classrooms'}`;
  return lastPage > 1 ? `${count} · page ${data.page} of ${lastPage}` : count;
}
