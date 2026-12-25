/** Every time a User sees is in Bangkok time. */
export const TIME_ZONE = 'Asia/Bangkok';

/** `Tue 1 Dec`. */
const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

/** `23:59`. */
const TIME_FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The time of day of `time` (ISO UTC) in Bangkok: `23:59`. */
export function formatTimeOfDay(time: string): string {
  return TIME_FORMAT.format(new Date(time));
}

/** `time` (ISO UTC) as a day and time in Bangkok: `Tue 1 Dec, 23:59`. */
export function formatDateTime(time: string): string {
  const date = DATE_FORMAT.format(new Date(time)).replace(',', '');
  return `${date}, ${formatTimeOfDay(time)}`;
}
