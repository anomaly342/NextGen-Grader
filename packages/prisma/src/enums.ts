import type { Db } from './prisma/db.ts';

// The contract's enums, without the database client: `apps/web` and
// `packages/lib` import their values from `@repo/prisma/enums`, because
// `@repo/prisma` itself loads Postgres. `satisfies` fails to compile when a member is missing here or is
// not in the contract.
//
// Each enum is exported twice under one name: the runtime values
// (`Role.TEACHER === 'TEACHER'`) and the type of one member (`role: Role`).

/** What the contract says an enum's members are, e.g. `ContractMembers<'Role'>`. */
type ContractMembers<Name extends keyof Db['enums']['public']> =
  Db['enums']['public'][Name]['members'];

/** One member of an enum's runtime values, e.g. `EnumValue<typeof Role>` = `'STUDENT' | 'TEACHER'`. */
type EnumValue<Members> = Members[keyof Members];

/** The `Role` enum: `Role.TEACHER` at runtime, `Role` as a type. */
export const Role = {
  STUDENT: 'STUDENT',
  TEACHER: 'TEACHER',
} as const satisfies ContractMembers<'Role'>;
export type Role = EnumValue<typeof Role>;

/** The `Language` enum: a Classroom's one submission language. */
export const Language = {
  C11: 'C11',
  CPP17: 'CPP17',
  JAVA: 'JAVA',
  PYTHON3: 'PYTHON3',
} as const satisfies ContractMembers<'Language'>;
export type Language = EnumValue<typeof Language>;

/** The `GradingMode` enum: how a Classroom's score is made up. */
export const GradingMode = {
  ALL_MANDATORY: 'ALL_MANDATORY',
  MANDATORY_AND_OPTIONAL: 'MANDATORY_AND_OPTIONAL',
  MANDATORY_AND_BONUS: 'MANDATORY_AND_BONUS',
} as const satisfies ContractMembers<'GradingMode'>;
export type GradingMode = EnumValue<typeof GradingMode>;

/** The `Semester` enum: the term of an academic year. */
export const Semester = {
  FIRST: 'FIRST',
  SECOND: 'SECOND',
  SUMMER: 'SUMMER',
} as const satisfies ContractMembers<'Semester'>;
export type Semester = EnumValue<typeof Semester>;

/** The `ProblemKind` enum: what a Section assignment makes its Problem. */
export const ProblemKind = {
  MANDATORY: 'MANDATORY',
  OPTIONAL: 'OPTIONAL',
} as const satisfies ContractMembers<'ProblemKind'>;
export type ProblemKind = EnumValue<typeof ProblemKind>;

/** The `TestcaseVisibility` enum: `SAMPLE` is shown with the statement, `HIDDEN` gives only its verdict. */
export const TestcaseVisibility = {
  SAMPLE: 'SAMPLE',
  HIDDEN: 'HIDDEN',
} as const satisfies ContractMembers<'TestcaseVisibility'>;
export type TestcaseVisibility = EnumValue<typeof TestcaseVisibility>;

/** The `SubmissionStatus` enum: where a Submission is in judging. */
export const SubmissionStatus = {
  QUEUED: 'QUEUED',
  COMPILING: 'COMPILING',
  JUDGING: 'JUDGING',
  DONE: 'DONE',
  COMPILE_ERROR: 'COMPILE_ERROR',
  JUDGE_ERROR: 'JUDGE_ERROR',
} as const satisfies ContractMembers<'SubmissionStatus'>;
export type SubmissionStatus = EnumValue<typeof SubmissionStatus>;

/** The `Verdict` enum: one test case's outcome. */
export const Verdict = {
  ACCEPTED: 'ACCEPTED',
  WRONG_ANSWER: 'WRONG_ANSWER',
  TIME_LIMIT: 'TIME_LIMIT',
  MEMORY_LIMIT: 'MEMORY_LIMIT',
  RUNTIME_ERROR: 'RUNTIME_ERROR',
} as const satisfies ContractMembers<'Verdict'>;
export type Verdict = EnumValue<typeof Verdict>;
