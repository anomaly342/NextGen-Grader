// Dev seed: enrolls one Student in enough Classrooms to see every My Classrooms state
// (3 pages at 10 per page, closed ones, each language, long Thai names).
// Usage, in packages/prisma: bun src/seeds/my-classrooms.ts
// The Student is the dev account test01 / password123 (the same one problems.ts uses), created when missing.
// Writes to DATABASE_URL. Running it again replaces the previous seed: everything owned by
// the seed Teacher is deleted first. Never run it against a shared database.
import { db } from '../prisma/db.ts';
import type { Language, Semester } from '../index.ts';

const SEED_TEACHER = {
  email: 'seed.teacher@kmutnb.ac.th',
  name: 'Seed Teacher',
  googleId: 'seed-teacher',
  avatarUrl: '',
  role: 'TEACHER',
} as const;

const SEED_DESCRIPTION = `ยินดีต้อนรับสู่ Section 1 ครับ
Labs: Tuesday 13:00–16:00, room 78-0602.
Upload your .cpp file before Sunday 23:59 each week. Late work is not graded.

Need help? Ask in the lab or come to office hours on Thursday 10:00–11:00.`;

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** courseCode, name, academic year, semester, language, the Student's Section, closed. */
type SeedClassroom = readonly [
  string,
  string,
  number,
  Semester,
  Language,
  number,
  boolean,
];

const COURSES: readonly (readonly [string, string, Language])[] = [
  ['010123120', 'Programming Fundamentals', 'CPP17'],
  ['010123121', 'โครงสร้างข้อมูล (Data Structures)', 'JAVA'],
  [
    '010123202',
    'การออกแบบและวิเคราะห์อัลกอริทึมสำหรับการแข่งขันเขียนโปรแกรมระดับนานาชาติ (Algorithm Design and Analysis for International Programming Contests)',
    'CPP17',
  ],
  ['010113011', 'Python for Data Analysis', 'PYTHON3'],
  ['010123131', 'Object-Oriented Programming', 'JAVA'],
  ['010113010', 'การเขียนโปรแกรมคอมพิวเตอร์ (Computer Programming)', 'C11'],
  ['010123210', 'ระบบปฏิบัติการ (Operating Systems)', 'C11'],
  ['010123215', 'Competitive Programming Practice', 'CPP17'],
];

const TERMS: readonly (readonly [number, Semester])[] = [
  [2569, 'FIRST'],
  [2568, 'SUMMER'],
  [2568, 'SECOND'],
];

/** 23 Classrooms: the newest term open, older terms closed. */
const CLASSROOMS: readonly SeedClassroom[] = TERMS.flatMap(
  ([academicYear, semester], termIndex) =>
    COURSES.map(([courseCode, name, language], courseIndex): SeedClassroom => [
      courseCode,
      name,
      academicYear,
      semester,
      language,
      (courseIndex % 4) + 1,
      termIndex > 0,
    ]),
).slice(0, 23);

/** Same account as problems.ts's DEV_STUDENT: test01 / password123, credentials already set. */
const DEV_STUDENT = {
  email: 'test01@judge-seed.kmutnb.ac.th',
  name: 'Test Student 01',
  googleId: 'judge-seed-test01',
  avatarUrl: '',
  username: 'test01',
  // bcrypt (cost 12, as the API) of 'password123'.
  passwordHash: '$2b$12$r1Ll5yRQlwWpNDKH/QRUQukfdb7pm6kwfnZKzAtfp/AIPVGcLGhhu',
  credentialsSetAt: new Date('2026-06-01T00:00:00Z'),
  role: 'STUDENT',
} as const;

const student =
  (await db.orm.public.User.where({ email: DEV_STUDENT.email })
    .select('id')
    .first()) ?? (await db.orm.public.User.select('id').create(DEV_STUDENT));

const count = await db.transaction(async (tx) => {
  const teacher =
    (await tx.orm.public.User.where({ email: SEED_TEACHER.email })
      .select('id')
      .first()) ?? (await tx.orm.public.User.select('id').create(SEED_TEACHER));
  await removePreviousSeed(tx, teacher.id);

  for (const [index, classroom] of CLASSROOMS.entries()) {
    const [
      courseCode,
      name,
      academicYear,
      semester,
      language,
      sectionNumber,
      isClosed,
    ] = classroom;
    const { id: classroomId } = await tx.orm.public.Classroom.select(
      'id',
    ).create({
      courseCode,
      name,
      academicYear,
      semester,
      language,
      // The first one shows the Section page's description with line breaks.
      description: index === 0 ? SEED_DESCRIPTION : null,
      ownerId: teacher.id,
      createdById: teacher.id,
      closedAt: isClosed ? new Date('2026-06-01T03:00:00Z') : null,
    });
    const { id: classroomTeacherId } =
      await tx.orm.public.ClassroomTeacher.select('id').create({
        classroomId,
        userId: teacher.id,
      });
    let sectionId = 0;
    for (let number = 1; number <= sectionNumber; number++) {
      ({ id: sectionId } = await tx.orm.public.Section.select('id').create({
        classroomId,
        number,
        joinCode: createJoinCode(),
      }));
    }
    // The first one also lists the seed Teacher as a Section teacher of the Student's Section.
    if (index === 0) {
      await tx.orm.public.SectionTeacher.create({
        sectionId,
        classroomTeacherId,
      });
    }
    await tx.orm.public.Enrollment.create({
      classroomId,
      sectionId,
      userId: student.id,
      // One day apart, so sorting by date joined differs from the other sorts.
      createdAt: new Date(Date.UTC(2026, 5, 1 + ((index * 7) % 23))),
    });
  }
  return CLASSROOMS.length;
});

console.log(
  `Enrolled ${DEV_STUDENT.username} / password123 in ${count} seed Classrooms.`,
);
await db.close();

/** Deletes every Classroom the seed Teacher owns, with the Enrollments that block it. */
async function removePreviousSeed(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  teacherId: number,
): Promise<void> {
  const classrooms = await tx.orm.public.Classroom.where({ ownerId: teacherId })
    .select('id')
    .all();
  for (const { id } of classrooms) {
    await tx.orm.public.Enrollment.where({ classroomId: id }).deleteAll();
    await tx.orm.public.Classroom.where({ id }).delete();
  }
}

/** A random Join code; a clash with an existing one fails the run, so run it again. */
function createJoinCode(): string {
  return Array.from(
    { length: 5 },
    () =>
      JOIN_CODE_ALPHABET[Math.floor(Math.random() * JOIN_CODE_ALPHABET.length)],
  ).join('');
}
