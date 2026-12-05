import { API_ERROR_CODE, type KnownErrorCode } from '@repo/lib/api/error-codes';
import {
  JOIN_CODE_LENGTH,
  normalizeJoinCode,
} from '@repo/lib/classroom/join-code';
import { parsePageNumber } from '@repo/lib/url/page-number';
import {
  createParser,
  parseAsStringLiteral,
  type inferParserType,
  type SingleParser,
} from 'nuqs';

/** What My Classrooms can be sorted by. */
const CLASSROOMS_SORTS = ['term', 'courseCode', 'name', 'joinedAt'] as const;

/** Which way My Classrooms is sorted. */
const SORT_ORDERS = ['asc', 'desc'] as const;

/** The page size until the Student chooses one; up to this total its control stays hidden. */
export const DEFAULT_PAGE_SIZE = 10;

/** How many Classrooms a page of My Classrooms can hold. */
export const PAGE_SIZES = [10, 20, 50, 100] as const;

/** API error codes from `POST /classrooms/join` that belong under the Join code input. */
const JOIN_FIELD_ERROR_CODES: readonly KnownErrorCode[] = [
  API_ERROR_CODE.JOIN_CODE_INVALID,
  API_ERROR_CODE.JOINING_CLOSED,
  API_ERROR_CODE.CLASSROOM_CLOSED,
  API_ERROR_CODE.ALREADY_ENROLLED,
];

/** The page size a text asks for, or null for anything but the four offered. */
function parsePageSize(text: string): (typeof PAGE_SIZES)[number] | null {
  return PAGE_SIZES.find((size) => String(size) === text) ?? null;
}

/** `true` or `false` from its text, or null for any other text. */
function parseBooleanText(text: string): boolean | null {
  if (text === 'true') return true;
  if (text === 'false') return false;
  return null;
}

/**
 * The My Classrooms settings remembered in this browser, as nuqs parsers. Each
 * gives null for a missing or invalid value, so the page can tell it apart.
 */
const CLASSROOMS_SETTING_PARSERS = {
  sort: parseAsStringLiteral(CLASSROOMS_SORTS),
  order: parseAsStringLiteral(SORT_ORDERS),
  includeClosed: createParser({ parse: parseBooleanText, serialize: String }),
  pageSize: createParser({ parse: parsePageSize, serialize: String }),
};

/** The settings My Classrooms is listed by; the API takes the same names. */
export interface ClassroomsSettings {
  readonly sort: (typeof CLASSROOMS_SORTS)[number];
  readonly order: (typeof SORT_ORDERS)[number];
  readonly includeClosed: boolean;
  readonly pageSize: (typeof PAGE_SIZES)[number];
}

/** Each setting when neither the URL nor this browser has one. */
const DEFAULT_CLASSROOMS_SETTINGS: ClassroomsSettings = {
  sort: 'term',
  order: 'desc',
  includeClosed: true,
  pageSize: DEFAULT_PAGE_SIZE,
};

/** My Classrooms' URL state, for nuqs. `page` is never remembered; an invalid one counts as 1. */
export const CLASSROOMS_URL_PARSERS = {
  ...CLASSROOMS_SETTING_PARSERS,
  page: createParser({
    parse: parsePageNumber,
    serialize: String,
  }).withDefault(1),
};

/** The values My Classrooms is listed by. */
export interface ClassroomsQuery extends ClassroomsSettings {
  readonly page: number;
}

/** The `localStorage` entry holding the saved settings: one per browser, not per User. */
export const CLASSROOMS_STORAGE_KEY = 'classrooms-settings';

/** Each My Classrooms setting from one source (the URL or the saved object); null when missing or invalid. */
type SettingsFromSource = inferParserType<typeof CLASSROOMS_SETTING_PARSERS>;

/**
 * The settings to list My Classrooms by: each from the URL, else the one saved
 * in this browser (`saved`, each as its URL text), else the default.
 */
export function resolveClassroomsSettings(
  urlSettings: SettingsFromSource,
  saved: Readonly<Record<string, unknown>>,
): ClassroomsSettings {
  const savedSettings = parseSavedSettings(saved);
  return {
    sort:
      urlSettings.sort ??
      savedSettings.sort ??
      DEFAULT_CLASSROOMS_SETTINGS.sort,
    order:
      urlSettings.order ??
      savedSettings.order ??
      DEFAULT_CLASSROOMS_SETTINGS.order,
    includeClosed:
      urlSettings.includeClosed ??
      savedSettings.includeClosed ??
      DEFAULT_CLASSROOMS_SETTINGS.includeClosed,
    pageSize:
      urlSettings.pageSize ??
      savedSettings.pageSize ??
      DEFAULT_CLASSROOMS_SETTINGS.pageSize,
  };
}

/** The saved settings with the ones the Student just chose, each as its URL text; the other saved ones stay. */
export function mergeSavedClassroomsSettings(
  saved: Readonly<Record<string, unknown>>,
  changes: Partial<ClassroomsSettings>,
): Record<string, unknown> {
  const changedTexts = Object.fromEntries(
    Object.entries(changes).map(([name, value]) => [name, String(value)]),
  );
  return { ...saved, ...changedTexts };
}

/** Each saved setting parsed from its URL text; null for each one missing or invalid. */
function parseSavedSettings(
  saved: Readonly<Record<string, unknown>>,
): SettingsFromSource {
  const parseText = <Value>(
    parser: SingleParser<Value>,
    value: unknown,
  ): Value | null => (typeof value === 'string' ? parser.parse(value) : null);
  return {
    sort: parseText(CLASSROOMS_SETTING_PARSERS.sort, saved.sort),
    order: parseText(CLASSROOMS_SETTING_PARSERS.order, saved.order),
    includeClosed: parseText(
      CLASSROOMS_SETTING_PARSERS.includeClosed,
      saved.includeClosed,
    ),
    pageSize: parseText(CLASSROOMS_SETTING_PARSERS.pageSize, saved.pageSize),
  };
}

/** A typed or pasted Join code as the five-box input holds it: normalized, then cut to five characters. */
export function toJoinCodeFieldValue(raw: string): string {
  return normalizeJoinCode(raw).slice(0, JOIN_CODE_LENGTH);
}

/** Whether a `POST /classrooms/join` error code shows under the Join code input instead of above it. */
export function isJoinFieldErrorCode(code: KnownErrorCode | null): boolean {
  return code !== null && JOIN_FIELD_ERROR_CODES.includes(code);
}
