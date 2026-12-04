import { UserAvatar } from '@/components/common/user-avatar';
import type { StudentTeachers, TeacherProfile } from '@/lib/student-classroom';

/**
 * The People tab: the Section teachers (left out when there are none), then
 * the ClassroomTeachers. A Teacher in both lists shows in both; nobody is
 * marked as owner.
 */
export function SectionPeople({ teachers }: { teachers: StudentTeachers }) {
  const { sectionTeachers, classroomTeachers } = teachers;

  return (
    <>
      <h1 className="sr-only">People</h1>
      {sectionTeachers.length > 0 && (
        <TeacherList
          titleId="section-teachers"
          title="Section teachers"
          teachers={sectionTeachers}
        />
      )}
      <TeacherList
        titleId="classroom-teachers"
        title="Classroom teachers"
        teachers={classroomTeachers}
      />
    </>
  );
}

/** One titled list of teachers, each with photo and Display name. */
function TeacherList({
  titleId,
  title,
  teachers,
}: {
  /** The heading's id, which names the list's region. */
  titleId: string;
  title: string;
  teachers: readonly TeacherProfile[];
}) {
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-1.5">
      <h2 id={titleId} className="text-base font-medium">
        {title}
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-x-6">
        {teachers.map((teacher, index) => (
          // Teachers come without ids, and two may share a Display name.
          <li key={index} className="flex min-h-11 items-center gap-3">
            <UserAvatar user={teacher} className="size-8 text-xs" />
            <span className="text-[15px] leading-5.5 wrap-anywhere">
              {teacher.name}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
