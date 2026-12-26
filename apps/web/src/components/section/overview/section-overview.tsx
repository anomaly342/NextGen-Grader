import { getLanguageLabel, getTermLabel } from '@repo/lib/classroom/labels';
import { Separator } from '@repo/ui/separator';
import type { StudentClassroom } from '@/lib/student-classroom';

/** The Overview tab: what the Classroom is, and its description as plain text. */
export function SectionOverview({
  classroom,
}: {
  classroom: StudentClassroom;
}) {
  const { name, description } = classroom;
  /** The Classroom's facts, each a label and its value, in the order they show. */
  const facts: { term: string; value: string }[] = [
    { term: 'Course code', value: classroom.courseCode },
    { term: 'Section', value: `Section ${classroom.sectionNumber}` },
    {
      term: 'Term',
      value: getTermLabel(classroom.academicYear, classroom.semester),
    },
    { term: 'Language', value: getLanguageLabel(classroom.language) },
    {
      term: 'Status',
      value: classroom.closedAt === null ? 'Open' : 'Closed',
    },
  ];

  return (
    <>
      <h1 className="text-2xl leading-tight font-medium tracking-[-0.01em] wrap-anywhere md:text-[28px]">
        {name}
      </h1>
      <dl className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-x-6 gap-y-4">
        {facts.map(({ term, value }) => (
          <div key={term} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-muted-foreground text-[13px] leading-4.5">
              {term}
            </dt>
            <dd className="text-[15px] leading-5.5 wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      {description?.trim() && (
        <>
          <Separator />
          <section
            aria-labelledby="section-description"
            className="flex flex-col gap-2"
          >
            <h2 id="section-description" className="text-base font-medium">
              Description
            </h2>
            <p className="max-w-[68ch] text-[15px] leading-6 wrap-anywhere whitespace-pre-line">
              {description}
            </p>
          </section>
        </>
      )}
    </>
  );
}
