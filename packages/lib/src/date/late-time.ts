/** Late times are shown in Bangkok time. */
const TIME_ZONE = 'Asia/Bangkok';

/** `2026-12-17`: a calendar day in Bangkok, to compare days. */
const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });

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

/** One day in milliseconds. */
const DAY_MS = 24 * 60 * 60 * 1000;

/** A late time as a row shows it. */
export interface LateTimeLabel {
  /** `Due today, 23:59`, `Due tomorrow, 23:59` or `Due Tue 1 Dec, 23:59`. */
  readonly text: string;
  /** Still ahead and due today or tomorrow, so the row warns. */
  readonly isSoon: boolean;
}

/**
 * A late time (ISO UTC) as a row shows it, in Bangkok time. Display only;
 * `now` decides only the wording and the warning.
 */
export function formatLateTime(lateAfter: string, now: Date): LateTimeLabel {
  const lateTime = new Date(lateAfter);
  const time = TIME_FORMAT.format(lateTime);
  const daysAway =
    (Date.parse(DAY_FORMAT.format(lateTime)) -
      Date.parse(DAY_FORMAT.format(now))) /
    DAY_MS;
  const isAhead = lateTime > now;
  if (daysAway === 0) return { text: `Due today, ${time}`, isSoon: isAhead };
  if (daysAway === 1) return { text: `Due tomorrow, ${time}`, isSoon: true };
  const date = DATE_FORMAT.format(lateTime).replace(',', '');
  return { text: `Due ${date}, ${time}`, isSoon: false };
}
