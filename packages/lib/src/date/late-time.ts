import { formatDateTime, formatTimeOfDay, TIME_ZONE } from './date-time.ts';

/** `2026-12-17`: a calendar day in Bangkok, to compare days. */
const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE });

/** One day in milliseconds. */
const DAY_MS = 24 * 60 * 60 * 1000;

/** A late time as a row shows it. */
export interface LateTimeLabel {
  /** `Due today, 23:59`, `Due tomorrow, 23:59` or `Due Tue 1 Dec, 23:59`. */
  readonly text: string;
  /** The same without "Due": `Today, 23:59`, `Tomorrow, 23:59` or `Tue 1 Dec, 23:59`. */
  readonly time: string;
  /** Still ahead and due today or tomorrow, so the row warns. */
  readonly isSoon: boolean;
  /** Already passed, so an upload now is late. */
  readonly isPast: boolean;
}

/**
 * A late time (ISO UTC) as a row shows it, in Bangkok time. Display only;
 * `now` decides only the wording and the colour.
 */
export function formatLateTime(lateAfter: string, now: Date): LateTimeLabel {
  const lateTime = new Date(lateAfter);
  const isPast = now > lateTime;
  const daysAway =
    (Date.parse(DAY_FORMAT.format(lateTime)) -
      Date.parse(DAY_FORMAT.format(now))) /
    DAY_MS;
  const clock = formatTimeOfDay(lateAfter);
  if (daysAway === 0) {
    return {
      text: `Due today, ${clock}`,
      time: `Today, ${clock}`,
      isSoon: lateTime > now,
      isPast,
    };
  }
  if (daysAway === 1) {
    return {
      text: `Due tomorrow, ${clock}`,
      time: `Tomorrow, ${clock}`,
      isSoon: true,
      isPast,
    };
  }
  const time = formatDateTime(lateAfter);
  return { text: `Due ${time}`, time, isSoon: false, isPast };
}
