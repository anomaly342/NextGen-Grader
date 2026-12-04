import { getLastPage, getPageRange } from '@repo/lib/url/page-number';
import { Separator } from '@repo/ui/separator';
import { Pagination } from '@/components/common/pagination';
import { UserAvatar } from '@/components/common/user-avatar';
import type {
  ClassmatesPage,
  SectionPerson,
  StudentTeachers,
} from '@/lib/student-classroom';

/**
 * The People tab: the Section teachers (left out when there are none), the
 * ClassroomTeachers, and the Student's classmates (20 per page, with the
 * Student among them). A Teacher in both lists shows in both; nobody is marked
 * as owner.
 */
export function SectionPeople({
  teachers,
  classmates,
  basePath,
}: {
  teachers: StudentTeachers;
  classmates: ClassmatesPage;
  /** The People tab's path, used to build `?page=` links. */
  basePath: string;
}) {
  const { sectionTeachers, classroomTeachers } = teachers;
  const lastPage = getLastPage(classmates.total, classmates.pageSize);
  const { start, end } = getPageRange(classmates);

  return (
    <>
      <h1 className="sr-only">People</h1>
      {sectionTeachers.length > 0 && (
        <>
          <PersonList
            titleId="section-teachers"
            title="Section teachers"
            people={sectionTeachers}
          />
          <Separator />
        </>
      )}
      <PersonList
        titleId="classroom-teachers"
        title="Classroom teachers"
        people={classroomTeachers}
      />
      <Separator />
      <section aria-labelledby="classmates" className="flex flex-col gap-1.5">
        <div className="flex items-baseline gap-2.5">
          <h2 id="classmates" className="text-base font-medium">
            Classmates
          </h2>
          <span className="text-muted-foreground text-[13px] leading-4.5">
            {formatStudentCount(classmates.total)}
          </span>
        </div>
        <PersonRows people={classmates.items} />
        {lastPage > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-1.5">
            <p className="text-muted-foreground text-[13px] leading-4.5 tabular-nums">
              {start}–{end} of {classmates.total}
            </p>
            <Pagination
              page={classmates.page}
              lastPage={lastPage}
              basePath={basePath}
              label="Classmates pages"
            />
          </div>
        )}
      </section>
    </>
  );
}

/** One titled list of people, each with photo and Display name. */
function PersonList({
  titleId,
  title,
  people,
}: {
  /** The heading's id, which names the list's region. */
  titleId: string;
  title: string;
  people: readonly SectionPerson[];
}) {
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-1.5">
      <h2 id={titleId} className="text-base font-medium">
        {title}
      </h2>
      <PersonRows people={people} />
    </section>
  );
}

/** A responsive grid of people rows, each showing a photo and Display name. */
function PersonRows({ people }: { people: readonly SectionPerson[] }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(240px,100%),1fr))] gap-x-6">
      {people.map((person, index) => (
        // Teachers and classmates come without ids, and two may share a Display name.
        <li key={index} className="flex min-h-11 items-center gap-3">
          <UserAvatar user={person} className="size-8 text-xs" />
          <span className="text-[15px] leading-5.5 wrap-anywhere">
            {person.name}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The Student count beside the Classmates heading: `"1 Student"` or `"48 Students"`. */
function formatStudentCount(total: number): string {
  return `${total} ${total === 1 ? 'Student' : 'Students'}`;
}
