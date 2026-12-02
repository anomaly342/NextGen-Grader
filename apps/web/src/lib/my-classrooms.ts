import { createParser, parseAsStringLiteral, type inferParserType } from 'nuqs';
import { parsePageNumber } from '@/lib/page-number';

/** What My Classrooms can be sorted by. */
const MY_CLASSROOMS_SORTS = ['term', 'courseCode', 'name', 'joinedAt'] as const;

/** Which way My Classrooms is sorted. */
const SORT_ORDERS = ['asc', 'desc'] as const;

/** The page size until the Student chooses one; up to this total its control stays hidden. */
export const DEFAULT_PAGE_SIZE = 10;

/** How many Classrooms a page of My Classrooms can hold. */
export const PAGE_SIZES = [10, 20, 50, 100] as const;

/** The page size a URL's `pageSize` asks for, or null (so the default) for anything but the four offered. */
function parsePageSize(text: string): (typeof PAGE_SIZES)[number] | null {
  return PAGE_SIZES.find((size) => String(size) === text) ?? null;
}

/** My Classrooms' URL state, for nuqs; the API takes the same names. An invalid value counts as the default. */
export const MY_CLASSROOMS_URL_PARSERS = {
  sort: parseAsStringLiteral(MY_CLASSROOMS_SORTS).withDefault('term'),
  order: parseAsStringLiteral(SORT_ORDERS).withDefault('desc'),
  pageSize: createParser({
    parse: parsePageSize,
    serialize: String,
  }).withDefault(DEFAULT_PAGE_SIZE),
  page: createParser({
    parse: parsePageNumber,
    serialize: String,
  }).withDefault(1),
};

/** The values My Classrooms is listed by. */
export type MyClassroomsQuery = inferParserType<
  typeof MY_CLASSROOMS_URL_PARSERS
>;
