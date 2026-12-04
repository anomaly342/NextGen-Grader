import {
  getLanguageLabel,
  getShortLanguageLabel,
  getTermLabel,
} from '@repo/lib/classroom/labels';
import { cn } from '@repo/ui/lib/utils';
import { CalendarIcon, LockIcon } from 'lucide-react';
import Link from 'next/link';
import type { ClassroomListItem } from '@/hooks/use-classrooms';
import { getSectionPath } from '@/lib/section-path';

/** Background and language color of an open Classroom's card. */
const TINTS = [
  { card: 'bg-[#fbeedf]', language: 'text-[#9a5b00]' },
  { card: 'bg-[#ece6f7]', language: 'text-[#5b4a8a]' },
  { card: 'bg-[#e1f1e8]', language: 'text-[#16794a]' },
  { card: 'bg-[#e3eafb]', language: 'text-[#2449b8]' },
  { card: 'bg-[#dff0f4]', language: 'text-[#1f6f86]' },
] as const;

/** One Classroom in My Classrooms; the whole card opens the Student's own Section. */
export function ClassroomCard({ classroom }: { classroom: ClassroomListItem }) {
  const { courseCode, name, language, sectionNumber } = classroom;
  const isClosed = classroom.closedAt !== null;
  const term = getTermLabel(classroom.academicYear, classroom.semester);
  const languageLabel = getLanguageLabel(language);
  // In the card's corner; the full label is in the link's name.
  const shortLanguageLabel = getShortLanguageLabel(language);
  const tint = getTint(courseCode);

  return (
    <Link
      href={getSectionPath(classroom, 'overview')}
      aria-label={`${courseCode} ${name}, ${term}, ${languageLabel}, Section ${sectionNumber}${isClosed ? ', closed' : ''}`}
      className={cn(
        'focus-visible:ring-ring/50 flex w-full flex-col overflow-hidden rounded-xl border transition-shadow hover:shadow-md focus-visible:ring-3 focus-visible:outline-none',
        isClosed ? 'bg-background' : 'bg-card',
      )}
    >
      <article className="flex flex-1 flex-col">
        <div
          className={cn(
            'relative flex min-h-31 flex-1 flex-col gap-1 px-5 pt-4.5 pb-4',
            !isClosed && tint.card,
          )}
        >
          <p className="text-muted-foreground text-[13px] leading-4.5 tracking-[0.02em]">
            {courseCode}
          </p>
          <h2
            title={name}
            className={cn(
              'line-clamp-2 max-w-[calc(100%-52px)] text-lg leading-[25px] wrap-anywhere',
              isClosed ? 'text-muted-foreground font-normal' : 'font-medium',
            )}
          >
            {name}
          </h2>
          <p className="text-muted-foreground pr-13 text-sm">
            Section {sectionNumber}
          </p>
          <span
            title={languageLabel}
            className={cn(
              'absolute right-4 bottom-4 flex h-10 min-w-10 items-center justify-center rounded-[10px] border px-2 tracking-[-0.02em]',
              shortLanguageLabel.length > 2 ? 'text-[13px]' : 'text-[15px]',
              isClosed
                ? 'border-input text-muted-foreground'
                : ['bg-card border-transparent font-semibold', tint.language],
            )}
          >
            {shortLanguageLabel}
          </span>
          {isClosed && (
            <span className="bg-card border-input absolute top-4 right-4 flex items-center gap-1.25 rounded-full border px-2.25 py-0.75 text-xs font-medium text-[#4a5366]">
              <LockIcon aria-hidden className="size-3" />
              Closed
            </span>
          )}
        </div>
        <p className="text-muted-foreground flex min-h-13 items-center gap-1.5 border-t px-5 py-2.5 text-[13px]">
          <CalendarIcon aria-hidden className="size-3.5" />
          {term}
        </p>
      </article>
    </Link>
  );
}

/** The same course always gets the same tint. */
function getTint(
  courseCode: ClassroomListItem['courseCode'],
): (typeof TINTS)[number] {
  const sum = [...courseCode].reduce(
    (total, character) => total + character.codePointAt(0)!,
    0,
  );
  return TINTS[sum % TINTS.length]!;
}
