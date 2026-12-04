'use client';

import { getLastPage, getPageToMoveTo } from '@repo/lib/url/page-number';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/lib/utils';
import { NativeSelect, NativeSelectOption } from '@repo/ui/native-select';
import { Switch } from '@repo/ui/switch';
import {
  CircleAlertIcon,
  EyeOffIcon,
  PlusIcon,
  SchoolIcon,
} from 'lucide-react';
import { useQueryStates, type inferParserType } from 'nuqs';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { ClassroomCard } from '@/components/classrooms/classroom-card';
import { ClassroomGridSkeleton } from '@/components/classrooms/classroom-grid-skeleton';
import { JoinClassroomDialog } from '@/components/classrooms/join-classroom-dialog';
import { Pagination } from '@/components/common/pagination';
import { useLocalStorage } from '@/hooks/use-local-storage';
import { useClassrooms, type ClassroomsPage } from '@/hooks/use-classrooms';
import {
  CLASSROOMS_STORAGE_KEY,
  CLASSROOMS_URL_PARSERS,
  DEFAULT_PAGE_SIZE,
  mergeSavedClassroomsSettings,
  PAGE_SIZES,
  resolveClassroomsSettings,
  type ClassroomsQuery,
  type ClassroomsSettings,
} from '@/lib/classrooms';

/** shadcn's select is 32px tall; the repo's touch targets are 44px. */
const SELECT_SIZE_CLASS =
  '[&_select]:h-11 [&_select]:bg-card [&_select]:pr-9 [&_select]:pl-3.5';

/**
 * The design's 42×24px switch with an 18px thumb; shadcn's is 32×18. The thumb's
 * own classes sit under a group selector, so these need `!` to win.
 */
const SWITCH_SIZE_CLASS =
  'data-[size=default]:h-6 data-[size=default]:w-10.5 px-0.5 data-unchecked:bg-muted-foreground **:data-[slot=switch-thumb]:size-4.5! **:data-[slot=switch-thumb]:data-checked:translate-x-full!';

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

/** The Student's Classrooms as cards, with their sort, Show closed switch, page size, pages and Join dialog. */
export function Classrooms() {
  const [urlQuery, setQuery] = useQueryStates(CLASSROOMS_URL_PARSERS, {
    history: 'push',
  });
  const [isJoinDialogOpen, setIsJoinDialogOpen] = useState(false);
  const query = getCompleteQuery(urlQuery);
  const { readObject, writeObject } = useLocalStorage(CLASSROOMS_STORAGE_KEY);
  const { data, isPlaceholderData, isLoadingError, refetch } =
    useClassrooms(query);
  const pageToMoveTo = data ? getPageToMoveTo(data) : null;

  // A setting the URL lacks takes the saved one, then the default, before the list is
  // requested; replacing the history entry, so Back leaves the page.
  useEffect(() => {
    const urlSettings = {
      sort: urlQuery.sort,
      order: urlQuery.order,
      includeClosed: urlQuery.includeClosed,
      pageSize: urlQuery.pageSize,
    };
    if (!Object.values(urlSettings).includes(null)) return;
    void setQuery(resolveClassroomsSettings(urlSettings, readObject()), {
      history: 'replace',
    });
  }, [
    urlQuery.sort,
    urlQuery.order,
    urlQuery.includeClosed,
    urlQuery.pageSize,
    setQuery,
    readObject,
  ]);

  // A page past the end becomes the last page; replacing the history entry, so Back skips it.
  useEffect(() => {
    if (pageToMoveTo === null || isPlaceholderData) return;
    void setQuery({ page: pageToMoveTo }, { history: 'replace' });
  }, [pageToMoveTo, isPlaceholderData, setQuery]);

  /** Shows page 1 of the list by the settings the Student chose, and saves them. */
  const changeSettings = (changes: Partial<ClassroomsSettings>): void => {
    writeObject(mergeSavedClassroomsSettings(readObject(), changes));
    void setQuery({ ...changes, page: 1 });
  };

  const isFirstTimeEmpty =
    !isLoadingError &&
    data !== undefined &&
    query !== null &&
    pageToMoveTo === null &&
    data.total === 0 &&
    data.query.includeClosed;

  let content: ReactNode;
  if (isLoadingError) {
    content = <ClassroomsLoadError onRetry={() => void refetch()} />;
  } else if (!data || !query || pageToMoveTo !== null) {
    content = <ClassroomGridSkeleton />;
  } else if (isFirstTimeEmpty) {
    content = <ClassroomsEmptyState onJoin={() => setIsJoinDialogOpen(true)} />;
  } else {
    content = (
      <ClassroomsList
        data={data}
        query={query}
        isPlaceholderData={isPlaceholderData}
        onChangeSettings={changeSettings}
        onPageChange={(page) => void setQuery({ page }, { scroll: true })}
      />
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl leading-tight font-semibold tracking-[-0.01em] md:text-[28px]">
          Classrooms
        </h1>
        {!isFirstTimeEmpty && (
          <Button
            type="button"
            variant="ghost"
            className="text-primary hover:text-primary -mr-2 h-11 gap-2 rounded-lg px-2 text-[15px] font-semibold"
            onClick={() => setIsJoinDialogOpen(true)}
          >
            <PlusIcon aria-hidden className="size-4" />
            Join a Classroom
          </Button>
        )}
      </div>
      {content}
      <JoinClassroomDialog
        open={isJoinDialogOpen}
        onOpenChange={setIsJoinDialogOpen}
      />
    </>
  );
}

/** Loaded Classrooms view: count, Show closed switch, sort selector, cards (or filtered empty), and pagination. */
function ClassroomsList({
  data,
  query,
  isPlaceholderData,
  onChangeSettings,
  onPageChange,
}: {
  data: ClassroomsPage;
  query: ClassroomsQuery;
  isPlaceholderData: boolean;
  onChangeSettings: (changes: Partial<ClassroomsSettings>) => void;
  onPageChange: (page: number) => void;
}) {
  const sortId = useId();
  const pageSizeId = useId();
  const lastPage = getLastPage(data.total, query.pageSize);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <p role="status" className="text-muted-foreground text-sm font-medium">
          {getStatusText(data, query, isPlaceholderData)}
        </p>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 px-1 text-sm font-medium">
            <Switch
              checked={query.includeClosed}
              onCheckedChange={(checked) =>
                onChangeSettings({ includeClosed: checked })
              }
              className={SWITCH_SIZE_CLASS}
            />
            Show closed
          </label>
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
                const { sort, order } =
                  SORT_OPTIONS[event.target.selectedIndex]!;
                onChangeSettings({ sort, order });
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
      </div>

      {data.total === 0 ? (
        <div className="flex flex-col items-center gap-2.5 px-6 py-12 text-center">
          <span className="bg-muted text-muted-foreground flex size-13 items-center justify-center rounded-full">
            <EyeOffIcon aria-hidden className="size-6" />
          </span>
          <h2 className="mt-1 text-xl font-bold">No open Classrooms</h2>
          <p className="text-muted-foreground max-w-95 text-[15px] leading-5.5">
            Turn on Show closed to see every Classroom.
          </p>
        </div>
      ) : (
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
      )}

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
                onChangeSettings({
                  pageSize: PAGE_SIZES[event.target.selectedIndex]!,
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
            onPageChange={onPageChange}
          />
        </div>
      )}
    </>
  );
}

/** Error state shown when loading the Student's Classrooms fails. */
function ClassroomsLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-2.5 px-6 py-12 text-center"
    >
      <span className="bg-destructive/10 text-destructive flex size-13 items-center justify-center rounded-full">
        <CircleAlertIcon aria-hidden className="size-6" />
      </span>
      <h2 className="mt-1 text-xl font-bold">Couldn’t load your Classrooms</h2>
      <p className="text-muted-foreground max-w-95 text-[15px] leading-5.5">
        Check your connection, then try again.
      </p>
      <Button
        variant="outline"
        className="border-input bg-card mt-2 h-11 px-4.5 text-[15px] font-bold"
        onClick={onRetry}
      >
        Try again
      </Button>
    </div>
  );
}

/** First-time empty state shown before the Student has joined any Classroom. */
function ClassroomsEmptyState({ onJoin }: { onJoin: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
      <span className="bg-sidebar-accent text-primary flex size-13 items-center justify-center rounded-full">
        <SchoolIcon aria-hidden className="size-6" />
      </span>
      <h2 className="mt-1 text-xl font-bold">No Classrooms yet</h2>
      <p className="text-muted-foreground max-w-90 text-[15px] leading-5.5">
        Ask your teacher for a Join code, then join your Section here.
      </p>
      <Button
        type="button"
        className="mt-2 h-11 gap-2 rounded-lg px-4.5 text-[15px] font-bold"
        onClick={onJoin}
      >
        <PlusIcon aria-hidden className="size-4.5" />
        Join a Classroom
      </Button>
    </div>
  );
}

/** The query to list by, or null while a setting is missing from the URL. */
function getCompleteQuery({
  sort,
  order,
  includeClosed,
  pageSize,
  page,
}: inferParserType<typeof CLASSROOMS_URL_PARSERS>): ClassroomsQuery | null {
  if (sort === null || order === null) return null;
  if (includeClosed === null || pageSize === null) return null;
  return { sort, order, includeClosed, pageSize, page };
}

/** The line above the cards: the count and page, or what a changed list is waiting for. */
function getStatusText(
  data: ClassroomsPage,
  query: ClassroomsQuery,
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
