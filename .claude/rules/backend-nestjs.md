---
paths:
  - 'apps/api/**/*.ts'
---

# API (apps/api, NestJS)

Where code goes and what it's called. `bun run lint` runs `scripts/check-file-names.mjs`, which enforces the rules
marked _(checked)_. Style rules applied at review time live in `CODING_STANDARDS.md`.

## Files and folders

- One module per domain, folder and files named after it: plural when countable (`sessions/`, `SessionsModule`),
  singular when uncountable or infrastructure (`auth`, `redis`, `prisma`). Types for one item stay singular
  (`SessionUser`).
- File names are `<kebab-name>.<kind>.ts` _(checked)_. Kinds: `module`, `controller`, `service`, `guard`, `interceptor`,
  `decorator`, `filter`, `pipe`, `middleware`, `dto`, `interface`, `constants`, `util`, `setup`, `schema`, plus
  `.spec.ts` next to the file it tests and `.e2e-spec.ts` in `test/`.
- An OpenAPI schema written by hand (for a shape Swagger cannot read from a class, such as the `User` type) is a
  `.schema.ts` in `common/swagger/schemas/` _(checked)_. It is neither a DTO nor a constant.
- Every type named `…Dto` goes in `dto/` as `.dto.ts` _(checked)_: request bodies are class-validator classes
  (`LoginDto`), responses and their row shapes too. A DB-derived type both apps use (`User`) comes from `@repo/prisma`
  (see `prisma-db.md`); never redefine it in an app.
- Every other data type, `type` aliases included, goes in `interfaces/` as `.interface.ts` _(checked)_.
- A PATCH DTO built from a create DTO passes `{ skipNullProperties: false }` to `PartialType`. Its default skips every
  validator on `null`, so a `null` for a required column reaches the database as a 500 instead of a 400. Fields that
  `null` clears carry `@IsOptional()` in the create DTO.
- One export per file; only `.constants.ts` may export several _(checked)_.
- A path id or number goes through `ParsePositiveIntPipe` _(checked)_.
- Query DTOs convert with `@Type(() => Number)` and set defaults as field values. The global `ValidationPipe` returns
  the converted object even without `transform` (a side effect of `whitelist`), so a route adds no pipe of its own.
- `src/common/` holds shared code, one folder per kind: `guards/`, `decorators/`, `middleware/`, `pipes/`, `swagger/`,
  `utils/`. **Every** guard, decorator, middleware and pipe lives there, even one only a single module uses today; such
  a guard may import that module's constants.
- Helpers used by one class are `private` methods of it _(checked for services)_. Helpers shared across modules go in
  `src/common/utils/`.
- `test/support/` (e2e doubles and helpers) mirrors `src/`'s layout, with shared types in `test/support/interfaces/`. A
  helper two e2e specs need lives there; look there before writing one.

## Imports and injection

- Across modules import with `@/` (`@/sessions/sessions.service`), never `../` _(checked in `src/`)_. `./` is for the
  same folder. Inside `test/`, `../` between test files is fine; reach `src/` through `@/`.
- Name an injected dependency after its type in camelCase, never shortened: `prismaService: PrismaService`,
  `redisService: Redis`, `jwtService: JwtService` _(checked for those three)_.
- Persist through `PrismaService` (models come from the `@repo/prisma` contract); no entity classes. Transactions call
  `db.transaction` from `@repo/prisma` directly; `PrismaService` does not re-expose it.
- ORM queries (filters, pagination, locks, aggregates):
  `packages/prisma/.claude/skills/prisma-8/references/queries-postgres.md`. It is long: grep its `##` headings and read
  only the section for the query at hand. It imports `or` / `and` / `not`, which `apps/api` cannot; `fns` covers the
  first two: `.where((user, { fns }) => fns.or(user.email.ilike(p), user.name.ilike(p)))`. It leaves out that `upsert`
  compares the primary key unless `conflictOn` names the unique columns, and that `update: {}` keeps the existing row.
- A filter with an optional condition is one `.where()` whose callback collects `conditions`, pushes the optional one
  inside an `if`, and returns `fns.and(...conditions)`. A condition on a to-one relation's column is written
  `relation.some(...)`; the reference shows it only on to-many:
  ```ts
  .where((classroomTeacher, { fns }) => {
    const conditions = [classroomTeacher.userId.eq(userId)];
    if (!includeClosed) {
      conditions.push(classroomTeacher.classroom.some(({ closedAt }) => closedAt.isNull()));
    }
    return fns.and(...conditions);
  })
  ```
- An `orderBy` shared by several models takes a `Pick` of `ModelOrderAccessor<'X'>` (the columns they share) and returns
  `OrderByItem`, both from `@repo/prisma`. A method call on a union of two models' queries fails to type-check (TS2349),
  so each model gets its own query. `orderByField` takes only the model's own columns, not a relation's.

## Access

- `@Roles` goes on each route handler, never on a controller _(checked)_. `RolesGuard` reads only the handler, so a new
  route never inherits access from its class. It lists exactly the Roles that may do the action; the error a refused
  Role gets follows from that.
- Check membership from `ClassroomTeacher.where({ classroomId, userId })`: no row is 404. A read of the Classroom
  `include`s what it needs in that query. A read of a child (a Section) checks membership first, then queries the child
  model, so the two 404s stay apart. A query that writes or locks the `Classroom` row itself puts membership in its
  `where` instead (`classroom.teachers.some(…)`), unless "no row" can also mean something else (close: the Classroom is
  already closed): then select first, as a write to another model always does.
- Owner-only routes check first, then write: select the caller's `ClassroomTeacher` with the Classroom's `ownerId` (no
  row is 404, another owner is 403), then write with `ownerId` in the `where` when the write is to `Classroom`.
- Write the 404 and 403 throws out in full in each method.
- Membership checks take no row lock: a request that overlaps the caller's removal may still go through. Lock a row only
  when a write depends on stored values that must fit together (grading settings). When a row that a write refers to may
  be deleted meanwhile, write without a lock and map the foreign-key violation (`isConstraintViolation`) to the error
  the check gives.

## Responses

- An edit or action returns no body (200; a delete 204). A create returns only the new id, except creating a Section,
  which returns the Section because the server generates its number and Join code, and joining, which returns the
  Classroom id and Section number because the Student knows only the Join code.
- Return ids and let the client derive flags (`ownerId`, not `isOwner`). Leave an id out of a view whose reader must not
  learn it (`ownerId` in the Student view).

## Tests

- Which tests to write is agreed per task at seams (the `tdd` skill), not one per function or class.
- Name test variables `inputX`, `mockX`, `actualX`, `expectedX` _(checked for those declared in an `it`)_. E2E tests use
  Given-When-Then comments.
