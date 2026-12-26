import type {
  CreateInput,
  ModelAccessor,
  Orderable,
} from '@prisma/orm-postgres/orm-client';
import type { Contract, FieldOutputTypes } from './prisma/contract.d.ts';

export * from './enums.ts';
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
