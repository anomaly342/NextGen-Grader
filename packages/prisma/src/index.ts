import type {
  CreateInput,
  ModelAccessor,
  Orderable,
} from '@prisma/orm-postgres/orm-client';
import type { Contract, FieldOutputTypes } from './prisma/contract.d.ts';
import { db } from './prisma/db.ts';

export { contract, db, type Db } from './prisma/db.ts';
export type { Contract } from './prisma/contract.d.ts';

/** Row type of a model in the `public` namespace, e.g. `ModelRow<'User'>`. */
export type ModelRow<Name extends keyof FieldOutputTypes['public']> =
  FieldOutputTypes['public'][Name];

/**
 * What `create` accepts for a model in the `public` namespace, e.g.
 * `ModelCreateInput<'Classroom'>`: required columns, columns with a default
 * as optional. A request body DTO `implements` it (minus server-set columns).
 */
export type ModelCreateInput<Name extends keyof FieldOutputTypes['public']> =
  CreateInput<Contract, Name, 'public'>;

/** A model in the `public` namespace as an `orderBy` callback sees it, e.g. `ModelOrderAccessor<'Enrollment'>`. */
export type ModelOrderAccessor<Name extends keyof FieldOutputTypes['public']> =
  ModelAccessor<Contract, Name, 'public'>;

/** What an `orderBy` callback returns. The ORM does not export this type by name. */
export type OrderByItem = ReturnType<Orderable['asc']>;

/** One member of an enum's runtime values, e.g. `EnumValue<typeof Role>` = `'STUDENT' | 'TEACHER'`. */
type EnumValue<Members> = Members[keyof Members];

// Each enum is exported twice under one name: the runtime values
// (`Role.TEACHER === 'TEACHER'`) and the type of one member (`role: Role`).
// Prisma 8 emits only the values, so the types are derived from them here.

/** The `Role` enum: `Role.TEACHER` at runtime, `Role` as a type. */
export const Role = db.enums.public.Role.members;
export type Role = EnumValue<typeof Role>;

/** The `Language` enum: a Classroom's one submission language. */
export const Language = db.enums.public.Language.members;
export type Language = EnumValue<typeof Language>;

/** The `GradingMode` enum: how a Classroom's score is made up. */
export const GradingMode = db.enums.public.GradingMode.members;
export type GradingMode = EnumValue<typeof GradingMode>;

/** The `Semester` enum: the term of an academic year. */
export const Semester = db.enums.public.Semester.members;
export type Semester = EnumValue<typeof Semester>;

/** The `ProblemKind` enum: what a Section assignment makes its Problem. */
export const ProblemKind = db.enums.public.ProblemKind.members;
export type ProblemKind = EnumValue<typeof ProblemKind>;

/** The `TestcaseVisibility` enum: `SAMPLE` is shown with the statement, `HIDDEN` gives only its verdict. */
export const TestcaseVisibility = db.enums.public.TestcaseVisibility.members;
export type TestcaseVisibility = EnumValue<typeof TestcaseVisibility>;

/** The `SubmissionStatus` enum: where a Submission is in judging. */
export const SubmissionStatus = db.enums.public.SubmissionStatus.members;
export type SubmissionStatus = EnumValue<typeof SubmissionStatus>;

/** The `Verdict` enum: one test case's outcome. */
export const Verdict = db.enums.public.Verdict.members;
export type Verdict = EnumValue<typeof Verdict>;

// Models with server-only columns (a hash, an id from another service) get one
// shared type of the columns safe to send to a client, picked, not omitted, so
// a new private column never leaks by accident. Every other model is used as
// `ModelRow<'X'>`, or a `Pick` of it, directly.

/** The User columns safe to send to a client. Server-only: `passwordHash`, `googleId`, `lastLoginAt`. */
export type User = Pick<
  ModelRow<'User'>,
  | 'id'
  | 'email'
  | 'name'
  | 'username'
  | 'avatarUrl'
  | 'role'
  | 'credentialsSetAt'
>;
