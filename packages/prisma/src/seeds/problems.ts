// Dev seed for Student Problems and judging (spec #53), until Teacher pages exist (Spec C).
// Usage, in packages/prisma: bun src/seeds/problems.ts
//
// Creates, owned by its own seed Teacher:
// - one Classroom per language, two Sections each, six seed Students (three per Section), seven Problems: Mandatory and
//   Optional, one not opened yet, two past their late time with late allowed (one Solved late, one only tried), one with
//   late not allowed, Sample and Hidden test cases, a Problem with two statement PDFs, and judged Submissions with
//   Results written directly (no judge needed). In the Python Classroom `test01` is above the Optional target;
// - one large Classroom (200 Students × 30 Problems × 10 Submissions) for the grade queries' speed check (ADR 0008);
// - the dev Student `test01` / `password123` (signs in with the username form, no Google account), in Section 1 of each
//   language Classroom with Submissions of their own.
//
// Writes to DATABASE_URL, and the statement PDFs to RustFS (ADR 0009): S3_ENDPOINT, S3_ACCESS_KEY_ID,
// S3_SECRET_ACCESS_KEY and S3_BUCKET, defaulting to docker-compose.yml's dev RustFS; the bucket is created if missing.
// Works on an empty database; running it again replaces the previous seed (everything the seed Teacher owns, and its
// Submissions). Never run it against a shared database.
//
// docs/ops/judge-vm.md and apps/api/scripts/load-test.ts find the A + B sources, Problems and Students by the
// `description`, names and emails given here: keep them in step.
import { createHash } from 'node:crypto';
import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  db,
  GradingMode,
  Language,
  ProblemKind,
  Role,
  Semester,
  SubmissionStatus,
  TestcaseVisibility,
  Verdict,
  type ModelCreateInput,
  type ModelRow,
} from '../index.ts';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Digest = ModelRow<'FsObject'>['digest'];
type UserId = ModelRow<'User'>['id'];
type ClassroomId = ModelRow<'Classroom'>['id'];
type SectionId = ModelRow<'Section'>['id'];
type ProblemId = ModelRow<'Problem'>['id'];

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Moment the seed is built around: open and late times are relative to it. */
const NOW_MS = Date.now();

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const JOIN_CODE_LENGTH = 5;
const SEED_EMAIL_DOMAIN = 'judge-seed.kmutnb.ac.th';
const ACADEMIC_YEAR = 2569;

/** RustFS, S3-compatible; the defaults match docker-compose.yml's dev service. */
const S3_BUCKET = process.env['S3_BUCKET'] ?? 'nextgen-grader';
const s3 = new S3Client({
  endpoint: process.env['S3_ENDPOINT'] ?? 'http://localhost:9000',
  region: 'us-east-1', // required by the SDK; RustFS ignores it
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env['S3_ACCESS_KEY_ID'] ?? 'nextgen-dev',
    secretAccessKey:
      process.env['S3_SECRET_ACCESS_KEY'] ?? 'nextgen-dev-secret',
  },
});

/** The contract's defaults for a Problem, which the seed keeps. */
const MAX_SCORE = 100;
const TIME_LIMIT_MS = 1000;
const MEMORY_LIMIT_KB = 256 * 1024;

const SEED_TEACHER = {
  email: `teacher@${SEED_EMAIL_DOMAIN}`,
  name: 'Judge Seed Teacher',
  googleId: 'judge-seed-teacher',
  avatarUrl: '',
  role: Role.TEACHER,
} as const satisfies ModelCreateInput<'User'>;

/** The Student a developer signs in as: `test01` / `password123`. Credentials are already set, so no setup page. */
const DEV_STUDENT = {
  email: `test01@${SEED_EMAIL_DOMAIN}`,
  name: 'Test Student 01',
  googleId: 'judge-seed-test01',
  avatarUrl: '',
  username: 'test01',
  // bcrypt (cost 12, as the API) of 'password123'.
  passwordHash: '$2b$12$r1Ll5yRQlwWpNDKH/QRUQukfdb7pm6kwfnZKzAtfp/AIPVGcLGhhu',
  credentialsSetAt: new Date('2026-06-01T00:00:00Z'),
  role: Role.STUDENT,
} as const satisfies ModelCreateInput<'User'>;

/** Seed Students 1–3 join Section 1, 4–6 Section 2. */
const SEED_STUDENT_COUNT = 6;
const SECTION_COUNT = 2;
/** Student profiles (SeedProblem.submissions); Student i gets profile i % PROFILE_COUNT. */
const PROFILE_COUNT = 3;

/** Section 2's late times come this much after Section 1's, so a moved Student's lateness changes. */
const SECTION_2_LATE_SHIFT_MS = 7 * DAY_MS;

const LARGE = {
  students: 200,
  problems: 30,
  mandatoryProblems: 20,
  submissionsPerProblem: 10,
  sections: 4,
} as const;

type SeedClassroom = Pick<
  ModelRow<'Classroom'>,
  'courseCode' | 'name' | 'language' | 'optionalTarget'
>;

const LANGUAGE_CLASSROOMS: readonly SeedClassroom[] = [
  {
    courseCode: '010123901',
    name: 'Judge Seed: C',
    language: Language.C11,
    optionalTarget: 200,
  },
  {
    courseCode: '010123902',
    name: 'Judge Seed: C++',
    language: Language.CPP17,
    optionalTarget: 200,
  },
  {
    courseCode: '010123903',
    name: 'Judge Seed: Java',
    language: Language.JAVA,
    optionalTarget: 200,
  },
  {
    courseCode: '010123904',
    name: 'Judge Seed: Python',
    language: Language.PYTHON3,
    // Below the 100 that profile 0 has from Fibonacci: an Optional score above the target.
    optionalTarget: 80,
  },
];

const FILE_EXTENSIONS: Readonly<Record<Language, string>> = {
  C11: 'c',
  CPP17: 'cpp',
  JAVA: 'java',
  PYTHON3: 'py',
};

/** A+B that passes everything, per language: the "judge one file" check in docs/ops/judge-vm.md uses it. */
const A_PLUS_B_ACCEPTED: Readonly<Record<Language, string>> = {
  C11: `#include <stdio.h>

int main(void) {
    long long a, b;
    scanf("%lld %lld", &a, &b);
    printf("%lld\\n", a + b);
    return 0;
}
`,
  CPP17: `#include <iostream>

int main() {
    long long a, b;
    std::cin >> a >> b;
    std::cout << a + b << '\\n';
}
`,
  JAVA: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        long a = in.nextLong(), b = in.nextLong();
        System.out.println(a + b);
    }
}
`,
  PYTHON3: `a, b = map(int, input().split())
print(a + b)
`,
};

/** A+B that overflows on the large Hidden test case (Python: subtracts instead). */
const A_PLUS_B_WRONG: Readonly<Record<Language, string>> = {
  C11: A_PLUS_B_ACCEPTED.C11.replace('long long a, b', 'int a, b')
    .replace('%lld %lld', '%d %d')
    .replace('%lld\\n', '%d\\n'),
  CPP17: A_PLUS_B_ACCEPTED.CPP17.replace('long long a, b', 'int a, b'),
  JAVA: A_PLUS_B_ACCEPTED.JAVA.replace(
    'long a = in.nextLong(), b = in.nextLong()',
    'int a = in.nextInt(), b = in.nextInt()',
  ),
  PYTHON3: A_PLUS_B_ACCEPTED.PYTHON3.replace('a + b', 'a - b'),
};

type SeedTestcase = Pick<ModelRow<'Testcase'>, 'visibility' | 'weight'> & {
  readonly input: string;
  readonly output: string;
};

/** How one Section assigns a Problem; the times are the Problem's (SeedProblem). */
type SeedAssignment = Pick<
  ModelRow<'SectionProblem'>,
  'problemKind' | 'position'
>;

/** One Submission; `passed` test cases (from the first) are accepted, the rest get `failVerdict`. */
type SeedSubmission = Pick<ModelRow<'Submission'>, 'status'> &
  Partial<Pick<ModelRow<'Submission'>, 'compilerMessage'>> & {
    readonly hoursAgo: number;
    readonly passed: number;
    readonly failVerdict: Verdict;
  };

type SeedProblem = Pick<ModelRow<'Problem'>, 'title' | 'statement'> &
  Pick<
    ModelRow<'SectionProblem'>,
    'allowLateSubmissions' | 'latePenaltyPct'
  > & {
    /** The statement PDFs in display order, each as its lines of text. */
    readonly pdfs: readonly (readonly string[])[];
    /** true = its Submissions point at real A+B solutions; false = at a note. */
    readonly hasRealSources: boolean;
    readonly testcases: readonly SeedTestcase[];
    /** Section 1, then Section 2. Positions follow a different order from late times. */
    readonly assignments: readonly [SeedAssignment, SeedAssignment];
    /** Days from now; negative = already open. */
    readonly opensInDays: number;
    /** Days from now for Section 1 (Section 2 is SECTION_2_LATE_SHIFT_MS later); null = never late. */
    readonly lateInDays: number | null;
    /** Per Student profile: what that Student submitted. */
    readonly submissions: readonly (readonly SeedSubmission[])[];
  };

/** One Student in a language Classroom: which Section they joined and which profile they follow. */
interface SeedMember {
  readonly userId: UserId;
  readonly sectionIndex: number;
  readonly profile: number;
}

const buildSample = (input: string, output: string): SeedTestcase => ({
  input,
  output,
  visibility: TestcaseVisibility.SAMPLE,
  weight: 1,
});
const buildHidden = (
  input: string,
  output: string,
  weight = 2,
): SeedTestcase => ({
  input,
  output,
  visibility: TestcaseVisibility.HIDDEN,
  weight,
});
const buildDone = (
  hoursAgo: number,
  passed: number,
  failVerdict: Verdict = Verdict.WRONG_ANSWER,
): SeedSubmission => ({
  hoursAgo,
  status: SubmissionStatus.DONE,
  passed,
  failVerdict,
});

const COMPILE_ERROR_MESSAGE = `Main: In function 'main':
Main:4:5: error: expected ';' before 'return'
    4 |     return 0
      |     ^~~~~~`;

/**
 * Profiles: 0 works steadily (late work too), 1 struggles (Solved late only), 2 has not started.
 * Late times: A+B in 3 days, Sum 2 days ago (late allowed, 20%), Maximum 1 day ago (late not allowed), Reverse 3 days
 * ago (late allowed, 50%; profile 0 tried it late and did not solve it).
 */
const PROBLEMS: readonly SeedProblem[] = [
  {
    title: 'A + B',
    statement: String.raw`Read two integers $a$ and $b$ on one line ($-10^9 \le a, b \le 10^9$) and print $a + b$.

| Input | Output |
| ----- | ------ |
| \`1 2\` | \`3\` |

> The sum may not fit in a 32-bit integer.`,
    pdfs: [],
    hasRealSources: true,
    testcases: [
      buildSample('1 2\n', '3\n'),
      buildSample('3 4\n', '7\n'),
      buildHidden('-5 5\n', '0\n'),
      buildHidden('123 456\n', '579\n'),
      buildHidden('1000000000 1000000000\n', '2000000000\n', 4),
    ],
    assignments: [
      { problemKind: ProblemKind.MANDATORY, position: 1 },
      { problemKind: ProblemKind.MANDATORY, position: 1 },
    ],
    opensInDays: -14,
    lateInDays: 3,
    allowLateSubmissions: false,
    latePenaltyPct: 0,
    submissions: [[buildDone(50, 4), buildDone(48, 5)], [buildDone(20, 4)], []],
  },
  {
    title: 'Sum of a List',
    statement: null,
    pdfs: [
      [
        'Sum of a List',
        '',
        'The first line holds n (1 <= n <= 100000).',
        'The second line holds n integers, each between -1000 and 1000.',
        'Print their sum.',
        '',
        'Example input:  3 / 1 2 3',
        'Example output: 6',
      ],
      [
        'Sum of a List: hints',
        '',
        'The largest sum is 100000 x 1000 = 10^8: a 32-bit integer is enough.',
        'Read the numbers as you go; you do not need to keep them.',
      ],
    ],
    hasRealSources: false,
    testcases: [
      buildSample('3\n1 2 3\n', '6\n'),
      buildHidden('1\n-1000\n', '-1000\n'),
      buildHidden('5\n10 -20 30 -40 50\n', '30\n'),
    ],
    assignments: [
      { problemKind: ProblemKind.MANDATORY, position: 2 },
      { problemKind: ProblemKind.MANDATORY, position: 2 },
    ],
    opensInDays: -10,
    lateInDays: -2,
    allowLateSubmissions: true,
    latePenaltyPct: 20,
    submissions: [[buildDone(24, 3)], [], []],
  },
  {
    title: 'Maximum',
    statement: String.raw`The first line holds $n$ ($1 \le n \le 10^5$), the second $n$ integers $x_1, \dots, x_n$.
Print $\max_i x_i$.`,
    pdfs: [],
    hasRealSources: false,
    testcases: [
      buildSample('3\n1 7 3\n', '7\n'),
      buildHidden('2\n-5 -9\n', '-5\n'),
      buildHidden('4\n0 0 0 0\n', '0\n'),
    ],
    assignments: [
      { problemKind: ProblemKind.MANDATORY, position: 3 },
      { problemKind: ProblemKind.MANDATORY, position: 3 },
    ],
    opensInDays: -7,
    lateInDays: -1,
    allowLateSubmissions: false,
    latePenaltyPct: 0,
    submissions: [[buildDone(40, 1), buildDone(12, 3)], [buildDone(10, 3)], []],
  },
  {
    title: 'Reverse a List',
    statement: String.raw`The first line holds $n$ ($1 \le n \le 10^5$), the second $n$ integers. Print them in reverse
order on one line.`,
    pdfs: [],
    hasRealSources: false,
    testcases: [
      buildSample('3\n1 2 3\n', '3 2 1\n'),
      buildHidden('1\n5\n', '5\n'),
      buildHidden('4\n1 1 2 2\n', '2 2 1 1\n'),
    ],
    assignments: [
      { problemKind: ProblemKind.MANDATORY, position: 5 },
      { problemKind: ProblemKind.MANDATORY, position: 6 },
    ],
    opensInDays: -8,
    lateInDays: -3,
    allowLateSubmissions: true,
    latePenaltyPct: 50,
    submissions: [[buildDone(36, 2)], [], []],
  },
  {
    title: 'Fibonacci',
    statement: String.raw`Print $F_n$ for the $n$ given ($0 \le n \le 40$), where $F_0 = 0$, $F_1 = 1$ and
$F_n = F_{n-1} + F_{n-2}$.`,
    pdfs: [],
    hasRealSources: false,
    testcases: [
      buildSample('10\n', '55\n'),
      buildHidden('0\n', '0\n'),
      buildHidden('40\n', '102334155\n', 4),
    ],
    assignments: [
      { problemKind: ProblemKind.OPTIONAL, position: 1 },
      { problemKind: ProblemKind.OPTIONAL, position: 1 },
    ],
    opensInDays: -7,
    lateInDays: null,
    allowLateSubmissions: false,
    latePenaltyPct: 0,
    submissions: [
      [
        {
          hoursAgo: 30,
          status: SubmissionStatus.COMPILE_ERROR,
          passed: 0,
          failVerdict: Verdict.WRONG_ANSWER,
          compilerMessage: COMPILE_ERROR_MESSAGE,
        },
        buildDone(29, 3),
      ],
      [buildDone(15, 2, Verdict.TIME_LIMIT)],
      [],
    ],
  },
  {
    title: 'Prime Check',
    statement: String.raw`Print \`YES\` if $n$ ($2 \le n \le 10^9$) is prime, \`NO\` otherwise.`,
    pdfs: [],
    hasRealSources: false,
    testcases: [
      buildSample('7\n', 'YES\n'),
      buildSample('9\n', 'NO\n'),
      buildHidden('2\n', 'YES\n'),
      buildHidden('999999937\n', 'YES\n', 4),
      buildHidden('999999938\n', 'NO\n'),
    ],
    // Mandatory in Section 2 only: a Problem's kind belongs to the Section assignment.
    assignments: [
      { problemKind: ProblemKind.OPTIONAL, position: 2 },
      { problemKind: ProblemKind.MANDATORY, position: 5 },
    ],
    opensInDays: -3,
    lateInDays: 10,
    allowLateSubmissions: true,
    latePenaltyPct: 50,
    submissions: [
      [
        {
          hoursAgo: 5,
          status: SubmissionStatus.JUDGE_ERROR,
          passed: 0,
          failVerdict: Verdict.WRONG_ANSWER,
        },
      ],
      [buildDone(3, 2, Verdict.RUNTIME_ERROR)],
      [],
    ],
  },
  {
    title: 'Hello, Judge',
    statement: 'Print `Hello, Judge!`.',
    pdfs: [],
    hasRealSources: false,
    testcases: [buildSample('', 'Hello, Judge!\n')],
    assignments: [
      { problemKind: ProblemKind.MANDATORY, position: 4 },
      { problemKind: ProblemKind.MANDATORY, position: 4 },
    ],
    opensInDays: 7,
    lateInDays: 14,
    allowLateSubmissions: false,
    latePenaltyPct: 0,
    submissions: [[], [], []],
  },
];

await createBucketIfMissing();
await db.transaction(async (tx) => {
  const teacherId = await findOrCreateUser(tx, SEED_TEACHER);
  await removePreviousSeed(tx, teacherId);
  const studentIds = await createSeedStudents(tx);
  const developerId = await findOrCreateUser(tx, DEV_STUDENT);
  const members = buildMembers(studentIds, developerId);
  for (const classroom of LANGUAGE_CLASSROOMS) {
    await seedLanguageClassroom(tx, teacherId, classroom, members);
  }
  await seedLargeClassroom(tx, teacherId);
});

console.log(
  `Seeded ${LANGUAGE_CLASSROOMS.length} language Classrooms and one large Classroom, with ` +
    `${DEV_STUDENT.username} / password123 in Section 1 of each language Classroom.`,
);
await db.close();

/** The id of the User with `user.email`, created when missing. */
async function findOrCreateUser(
  tx: Transaction,
  user: ModelCreateInput<'User'>,
): Promise<UserId> {
  const existing = await tx.orm.public.User.where({ email: user.email })
    .select('id')
    .first();
  if (existing) return existing.id;
  const { id } = await tx.orm.public.User.select('id').create(user);
  return id;
}

/** Deletes every Classroom the seed Teacher owns, with the Submissions and Enrollments that block it. */
async function removePreviousSeed(
  tx: Transaction,
  teacherId: UserId,
): Promise<void> {
  await tx.execute(
    tx.raw.sql`DELETE FROM "Submission" WHERE "problemId" IN (
      SELECT p.id FROM "Problem" p JOIN "Classroom" c ON c.id = p."classroomId" WHERE c."ownerId" = ${teacherId})`
      .affectedCount()
      .build(),
  );
  await tx.execute(
    tx.raw.sql`DELETE FROM "Enrollment" WHERE "classroomId" IN (
      SELECT id FROM "Classroom" WHERE "ownerId" = ${teacherId})`
      .affectedCount()
      .build(),
  );
  await tx.orm.public.Classroom.where({ ownerId: teacherId }).deleteAll();
}

/** Seed Students 1 to SEED_STUDENT_COUNT, in order. */
async function createSeedStudents(tx: Transaction): Promise<readonly UserId[]> {
  const ids: UserId[] = [];
  for (let number = 1; number <= SEED_STUDENT_COUNT; number++) {
    const id = await findOrCreateUser(tx, {
      email: `student${number}@${SEED_EMAIL_DOMAIN}`,
      name: `Seed Student ${number}`,
      googleId: `judge-seed-student-${number}`,
      avatarUrl: '',
      role: Role.STUDENT,
    });
    ids.push(id);
  }
  return ids;
}

/** The seed Students split over the two Sections, plus the developer in Section 1 with profile 0. */
function buildMembers(
  studentIds: readonly UserId[],
  developerUserId: UserId,
): readonly SeedMember[] {
  const members = studentIds.map((userId, index): SeedMember => ({
    userId,
    sectionIndex: index < SEED_STUDENT_COUNT / SECTION_COUNT ? 0 : 1,
    profile: index % PROFILE_COUNT,
  }));
  return [...members, { userId: developerUserId, sectionIndex: 0, profile: 0 }];
}

/** One language's Classroom: its Sections, Enrollments, Problems with their assignments, and Submissions. */
async function seedLanguageClassroom(
  tx: Transaction,
  teacherId: UserId,
  classroom: SeedClassroom,
  members: readonly SeedMember[],
): Promise<void> {
  const classroomId = await createClassroom(tx, teacherId, {
    ...classroom,
    gradingMode: GradingMode.MANDATORY_AND_OPTIONAL,
    optionalPoints: 5,
  });
  const sectionIds = await createSections(tx, classroomId, SECTION_COUNT);
  for (const { userId, sectionIndex } of members) {
    await tx.orm.public.Enrollment.create({
      classroomId,
      sectionId: sectionIds[sectionIndex]!,
      userId,
    });
  }
  for (const problem of PROBLEMS) {
    const problemId = await createProblem(tx, classroomId, problem);
    for (const [index, sectionId] of sectionIds.entries()) {
      await assignProblem(
        tx,
        { classroomId, sectionId, problemId },
        problem,
        index,
      );
    }
    await createSubmissions(
      tx,
      problemId,
      problem,
      classroom.language,
      members,
    );
    console.log(`  ${classroom.name}: ${problem.title} (Problem ${problemId})`);
  }
}

/** A Classroom owned and taught by the seed Teacher. */
async function createClassroom(
  tx: Transaction,
  teacherId: UserId,
  fields: SeedClassroom &
    Pick<ModelRow<'Classroom'>, 'gradingMode' | 'optionalPoints'>,
): Promise<ClassroomId> {
  const { id } = await tx.orm.public.Classroom.select('id').create({
    ...fields,
    academicYear: ACADEMIC_YEAR,
    semester: Semester.FIRST,
    ownerId: teacherId,
    createdById: teacherId,
  });
  await tx.orm.public.ClassroomTeacher.create({
    classroomId: id,
    userId: teacherId,
  });
  return id;
}

/** Sections 1 to `count`, their ids in number order. */
async function createSections(
  tx: Transaction,
  classroomId: ClassroomId,
  count: number,
): Promise<readonly SectionId[]> {
  const ids: SectionId[] = [];
  for (let number = 1; number <= count; number++) {
    const { id } = await tx.orm.public.Section.select('id').create({
      classroomId,
      number,
      joinCode: createJoinCode(),
    });
    ids.push(id);
  }
  return ids;
}

/** One Problem with its statement PDF (if any) and its test cases. */
async function createProblem(
  tx: Transaction,
  classroomId: ClassroomId,
  problem: SeedProblem,
): Promise<ProblemId> {
  const statementPdfSha1s: string[] = [];
  for (const lines of problem.pdfs) {
    statementPdfSha1s.push(await uploadStatementPdf(createPdf(lines)));
  }
  const { id: problemId } = await tx.orm.public.Problem.select('id').create({
    classroomId,
    title: problem.title,
    statement: problem.statement,
    statementPdfSha1s,
  });
  for (const [index, testcase] of problem.testcases.entries()) {
    const label = `seed: ${problem.title} #${index + 1}`;
    const inputDigest = await storeText(tx, testcase.input, `${label} input`);
    const outputDigest = await storeText(
      tx,
      testcase.output,
      `${label} output`,
    );
    await tx.orm.public.Testcase.create({
      problemId,
      position: index + 1,
      visibility: testcase.visibility,
      weight: testcase.weight,
      inputDigest,
      outputDigest,
    });
  }
  return problemId;
}

/** The Section assignment of `problem` to the Section at `sectionIndex`. */
async function assignProblem(
  tx: Transaction,
  ids: Pick<
    ModelRow<'SectionProblem'>,
    'classroomId' | 'sectionId' | 'problemId'
  >,
  problem: SeedProblem,
  sectionIndex: number,
): Promise<void> {
  const lateShiftMs = sectionIndex * SECTION_2_LATE_SHIFT_MS;
  await tx.orm.public.SectionProblem.create({
    ...ids,
    ...problem.assignments[sectionIndex]!,
    opensAt: new Date(NOW_MS + problem.opensInDays * DAY_MS),
    lateAfter:
      problem.lateInDays === null
        ? null
        : new Date(NOW_MS + problem.lateInDays * DAY_MS + lateShiftMs),
    allowLateSubmissions: problem.allowLateSubmissions,
    latePenaltyPct: problem.latePenaltyPct,
  });
}

/** Every member's Submissions to one Problem, by their profile. */
async function createSubmissions(
  tx: Transaction,
  problemId: ProblemId,
  problem: SeedProblem,
  language: Language,
  members: readonly SeedMember[],
): Promise<void> {
  const testcases = await tx.orm.public.Testcase.where({ problemId })
    .select('id', 'visibility', 'weight', 'outputDigest')
    .orderBy((testcase) => testcase.position.asc())
    .all();
  const sources = await storeSources(tx, language, problem);
  for (const { userId, profile } of members) {
    for (const submission of problem.submissions[profile]!) {
      const sourceDigest =
        submission.passed < testcases.length ? sources.wrong : sources.main;
      await createSubmission(
        tx,
        { userId, problemId, sourceDigest },
        submission,
        testcases,
      );
    }
  }
}

/**
 * The source files seeded Submissions point at: real solutions (accepted and wrong) when the Problem has them, else
 * a note saying the seeder wrote its Results.
 */
async function storeSources(
  tx: Transaction,
  language: Language,
  problem: SeedProblem,
): Promise<{ main: Digest; wrong: Digest }> {
  const extension = FILE_EXTENSIONS[language];
  if (problem.hasRealSources) {
    const main = await storeText(
      tx,
      A_PLUS_B_ACCEPTED[language],
      `seed: A + B accepted .${extension}`,
    );
    const wrong = await storeText(
      tx,
      A_PLUS_B_WRONG[language],
      `seed: A + B wrong .${extension}`,
    );
    return { main, wrong };
  }
  const comment = language === Language.PYTHON3 ? '#' : '//';
  const note = `${comment} Seeded Submission for "${problem.title}": the seeder wrote its Results; no judge ran it.\n`;
  const digest = await storeText(
    tx,
    note,
    `seed: ${problem.title} note .${extension}`,
  );
  return { main: digest, wrong: digest };
}

/** One Submission and, when it was judged, one Result per test case. */
async function createSubmission(
  tx: Transaction,
  ids: Pick<ModelRow<'Submission'>, 'userId' | 'problemId' | 'sourceDigest'>,
  submission: SeedSubmission,
  testcases: readonly Pick<
    ModelRow<'Testcase'>,
    'id' | 'visibility' | 'weight' | 'outputDigest'
  >[],
): Promise<void> {
  const isDone = submission.status === SubmissionStatus.DONE;
  const { id: submissionId } = await tx.orm.public.Submission.select(
    'id',
  ).create({
    ...ids,
    status: submission.status,
    rawScore: isDone ? calculateRawScore(submission.passed, testcases) : null,
    compilerMessage: submission.compilerMessage ?? null,
    testsVersion: submission.status === SubmissionStatus.JUDGE_ERROR ? null : 1,
    createdAt: new Date(NOW_MS - submission.hoursAgo * HOUR_MS),
  });
  if (!isDone) return;
  for (const [index, testcase] of testcases.entries()) {
    const verdict =
      index < submission.passed ? Verdict.ACCEPTED : submission.failVerdict;
    const outputDigest = await storeStudentOutput(tx, verdict, testcase);
    await tx.orm.public.Result.create({
      submissionId,
      testcaseId: testcase.id,
      verdict,
      timeMs: verdict === Verdict.TIME_LIMIT ? TIME_LIMIT_MS : 4 + index * 3,
      memoryKb:
        verdict === Verdict.MEMORY_LIMIT ? MEMORY_LIMIT_KB : 3_200 + index * 64,
      outputDigest,
    });
  }
}

/** Raw score when the first `passed` test cases pass: maxScore × passed weight ÷ total weight. */
function calculateRawScore(
  passed: number,
  testcases: readonly Pick<ModelRow<'Testcase'>, 'weight'>[],
): number {
  const total = testcases.reduce((sum, { weight }) => sum + weight, 0);
  const passedWeight = testcases
    .slice(0, passed)
    .reduce((sum, { weight }) => sum + weight, 0);
  return (MAX_SCORE * passedWeight) / total;
}

/**
 * The digest of the Student's output for a Sample test case: the expected one when accepted, a stored wrong one when
 * not. Hidden test cases keep no output.
 */
async function storeStudentOutput(
  tx: Transaction,
  verdict: Verdict,
  testcase: Pick<ModelRow<'Testcase'>, 'visibility' | 'outputDigest'>,
): Promise<Digest | null> {
  if (testcase.visibility !== TestcaseVisibility.SAMPLE) return null;
  if (verdict === Verdict.ACCEPTED) return testcase.outputDigest;
  return await storeText(tx, '0\n', 'seed: a wrong output');
}

/**
 * The large Classroom for the grade queries' speed check (ADR 0008), written in bulk with SQL: LARGE.students
 * Students over LARGE.sections Sections, LARGE.problems Problems assigned to every Section, and
 * LARGE.submissionsPerProblem judged Submissions per Student and Problem. Its Submissions have no Results: scores read
 * only `rawScore` and `createdAt`.
 */
async function seedLargeClassroom(
  tx: Transaction,
  teacherId: UserId,
): Promise<void> {
  const classroomId = await createClassroom(tx, teacherId, {
    courseCode: '010123999',
    name: 'Judge Seed: Large Classroom',
    language: Language.CPP17,
    gradingMode: GradingMode.MANDATORY_AND_OPTIONAL,
    optionalPoints: 5,
    optionalTarget: 300,
  });
  await createSections(tx, classroomId, LARGE.sections);
  const input = await storeText(tx, '1 2\n', 'seed: A + B #1 input');
  const output = await storeText(tx, '3\n', 'seed: A + B #1 output');
  const source = await storeText(
    tx,
    A_PLUS_B_ACCEPTED.CPP17,
    'seed: A + B accepted .cpp',
  );
  await createLargeStudents(tx, classroomId);
  await createLargeProblems(tx, classroomId, input, output);
  await createLargeSubmissions(tx, classroomId, source);
  console.log(
    `  Large Classroom ${classroomId}: ${LARGE.students} Students × ${LARGE.problems} Problems × ` +
      `${LARGE.submissionsPerProblem} Submissions`,
  );
}

/** LARGE.students Students, spread evenly over the large Classroom's Sections. */
async function createLargeStudents(
  tx: Transaction,
  classroomId: ClassroomId,
): Promise<void> {
  await tx.execute(
    tx.raw
      .sql`INSERT INTO "User" (email, name, "googleId", "avatarUrl", role, "updatedAt")
      SELECT 'large' || n || '@' || ${SEED_EMAIL_DOMAIN}, 'Large Student ' || n, 'judge-seed-large-' || n, '',
        'STUDENT', now()
      FROM generate_series(1, ${LARGE.students}) n
      ON CONFLICT (email) DO NOTHING`
      .affectedCount()
      .build(),
  );
  await tx.execute(
    tx.raw
      .sql`INSERT INTO "Enrollment" ("classroomId", "sectionId", "userId", "updatedAt")
      SELECT ${classroomId}, s.id, u.id, now()
      FROM (SELECT id, row_number() OVER (ORDER BY id) AS rank FROM "User"
            WHERE email LIKE 'large%@' || ${SEED_EMAIL_DOMAIN}) u
      JOIN "Section" s ON s."classroomId" = ${classroomId} AND s.number = (u.rank - 1) % ${LARGE.sections} + 1`
      .affectedCount()
      .build(),
  );
}

/**
 * LARGE.problems Problems with one Sample test case each, assigned to every Section: the first LARGE.mandatoryProblems
 * Mandatory, the rest Optional. Late times run from 15 days ago to 14 days ahead in an order unlike `position`; every
 * other Problem allows late Submissions at 20%.
 */
async function createLargeProblems(
  tx: Transaction,
  classroomId: ClassroomId,
  inputDigest: Digest,
  outputDigest: Digest,
): Promise<void> {
  await tx.execute(
    tx.raw
      .sql`INSERT INTO "Problem" ("classroomId", title, statement, "updatedAt")
      SELECT ${classroomId}, 'Large Problem ' || n, 'Print $a + b$.', now()
      FROM generate_series(1, ${LARGE.problems}) n`
      .affectedCount()
      .build(),
  );
  await tx.execute(
    tx.raw
      .sql`INSERT INTO "Testcase" ("problemId", position, visibility, "inputDigest", "outputDigest", "updatedAt")
      SELECT id, 1, 'SAMPLE', ${inputDigest}, ${outputDigest}, now() FROM "Problem" WHERE "classroomId" = ${classroomId}`
      .affectedCount()
      .build(),
  );
  await tx.execute(
    tx.raw
      .sql`INSERT INTO "SectionProblem" ("classroomId", "sectionId", "problemId", "problemKind", position,
        "opensAt", "lateAfter", "allowLateSubmissions", "latePenaltyPct", "updatedAt")
      SELECT ${classroomId}, s.id, p.id,
        CASE WHEN p.rank <= ${LARGE.mandatoryProblems} THEN 'MANDATORY' ELSE 'OPTIONAL' END,
        CASE WHEN p.rank <= ${LARGE.mandatoryProblems} THEN p.rank ELSE p.rank - ${LARGE.mandatoryProblems} END,
        now() - interval '30 days',
        now() + ((p.rank * 7) % 30 - 15) * interval '1 day',
        p.rank % 2 = 0, CASE WHEN p.rank % 2 = 0 THEN 20 ELSE 0 END, now()
      FROM (SELECT id, row_number() OVER (ORDER BY id) AS rank FROM "Problem" WHERE "classroomId" = ${classroomId}) p
      CROSS JOIN "Section" s WHERE s."classroomId" = ${classroomId}`
      .affectedCount()
      .build(),
  );
}

/**
 * LARGE.submissionsPerProblem Submissions per Student and Problem over the last 40 days, so some are late: every
 * seventh a Compile error, the rest Done with a score from 0 to 100.
 */
async function createLargeSubmissions(
  tx: Transaction,
  classroomId: ClassroomId,
  sourceDigest: Digest,
): Promise<void> {
  await tx.execute(
    tx.raw
      .sql`INSERT INTO "Submission" ("userId", "problemId", "sourceDigest", status, "rawScore", "testsVersion",
        "createdAt", "updatedAt")
      SELECT e."userId", p.id, ${sourceDigest},
        CASE WHEN k % 7 = 0 THEN 'COMPILE_ERROR' ELSE 'DONE' END,
        CASE WHEN k % 7 = 0 THEN NULL ELSE (e."userId" * 7 + p.id * 13 + k * 29) % 101 END,
        1,
        now() - ((e."userId" + p.id * 11 + k * 37) % (40 * 24)) * interval '1 hour',
        now()
      FROM "Enrollment" e
      JOIN "Problem" p ON p."classroomId" = e."classroomId"
      CROSS JOIN generate_series(1, ${LARGE.submissionsPerProblem}) k
      WHERE e."classroomId" = ${classroomId}`
      .affectedCount()
      .build(),
  );
}

/** Stores UTF-8 text in fsobjects; see storeFile. */
async function storeText(
  tx: Transaction,
  text: string,
  description: string,
): Promise<Digest> {
  return await storeFile(tx, new TextEncoder().encode(text), description);
}

/**
 * Stores bytes in fsobjects as a large object under their SHA-1, as CMS does, keeping one row per digest. The same
 * statement as the API's FsObjectsService, which this package cannot import.
 */
async function storeFile(
  tx: Transaction,
  bytes: Uint8Array,
  description: string,
): Promise<Digest> {
  const digest = createHash('sha1').update(bytes).digest('hex');
  await tx.execute(
    tx.raw.sql`INSERT INTO fsobjects (digest, loid, description)
      SELECT ${digest}, lo_from_bytea(0, ${bytes}), ${description}
      WHERE NOT EXISTS (SELECT 1 FROM fsobjects WHERE digest = ${digest})
      ON CONFLICT (digest) DO NOTHING`
      .affectedCount()
      .build(),
  );
  return digest;
}

/** Creates the RustFS bucket when it does not exist yet. */
async function createBucketIfMissing(): Promise<void> {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: S3_BUCKET }));
  } catch (err) {
    if (!(err instanceof Error) || err.name !== 'NotFound') throw err;
    await s3.send(new CreateBucketCommand({ Bucket: S3_BUCKET }));
  }
}

/**
 * Uploads a statement PDF to RustFS as statements/<sha1>.pdf (ADR 0009) and returns the SHA-1. The same bytes always
 * land on the same key, so a rerun, or a rolled-back seed, leaves nothing to clean up.
 */
async function uploadStatementPdf(bytes: Uint8Array): Promise<string> {
  const sha1 = createHash('sha1').update(bytes).digest('hex');
  await s3.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: `statements/${sha1}.pdf`,
      Body: bytes,
      ContentType: 'application/pdf',
    }),
  );
  return sha1;
}

/** A one-page PDF showing `lines` in Helvetica, with a correct cross-reference table. */
function createPdf(lines: readonly string[]): Uint8Array {
  const escapePdfText = (line: string): string =>
    line.replace(/[\\()]/g, (character) => `\\${character}`);
  const text = lines.map((line) => `(${escapePdfText(line)}) Tj T*`).join('\n');
  const content = `BT /F1 14 Tf 18 TL 72 760 Td\n${text}\nET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

/** A random Join code; a clash with an existing one fails the run, so run it again. */
function createJoinCode(): string {
  return Array.from(
    { length: JOIN_CODE_LENGTH },
    () =>
      JOIN_CODE_ALPHABET[Math.floor(Math.random() * JOIN_CODE_ALPHABET.length)],
  ).join('');
}
