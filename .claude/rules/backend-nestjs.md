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
  `decorator`, `filter`, `pipe`, `middleware`, `processor` (a `@nestjs/bullmq` queue consumer), `gateway` (Socket.IO),
  `dto`, `interface`, `constants`, `util`, `setup`, `schema`, `class` (a plain class Nest does not inject, made with
  `new`, such as one `CmsRpcConnection` per Worker), plus `.spec.ts` next to the file it tests and `.e2e-spec.ts` in
  `test/`.
- An OpenAPI schema written by hand (for a shape Swagger cannot read from a class, such as the `User` type) is a
  `.schema.ts` in `common/swagger/schemas/` _(checked)_. It is neither a DTO nor a constant.
- Every type named `…Dto` goes in `dto/` as `.dto.ts` _(checked)_: request bodies are class-validator classes
  (`LoginDto`), responses and their row shapes too. A DB-derived type both apps use (`User`) comes from `@repo/prisma`
  (see `prisma-db.md`); never redefine it in an app.
- Every other data type, `type` aliases included, goes in `interfaces/` as `.interface.ts` _(checked)_.
- A `.class.ts` goes in its module's `classes/` folder _(checked in `src/`)_, imported by its file: no `index.ts`.
- Each `interfaces/` and `dto/` folder has an `index.ts` with one re-export line per file:
  `export type * from './x.interface';` or `export * from './x.dto';`. Import from the folder (`@/cms/interfaces`,
  `./dto`), never from a file inside it _(checked)_. Files inside `interfaces/` import each other directly
  (`./cms-job.interface`). DTO files import other DTO files directly, even across modules
  (`@/classrooms/sections/dto/section-summary.dto`): DTOs are classes, and going through the indexes would make a
  runtime import cycle (`classrooms/dto` and `sections/dto` use each other). `index.ts` is allowed nowhere else.
- A PATCH DTO built from a create DTO passes `{ skipNullProperties: false }` to `PartialType`. Its default skips every
  validator on `null`, so a `null` for a required column reaches the database as a 500 instead of a 400. Fields that
  `null` clears carry `@IsOptional()` in the create DTO.
- One export per file; only `.constants.ts` and the `index.ts` files above may export several _(checked)_.
- A path id or number goes through `ParsePositiveIntPipe` _(checked)_.
- Query DTOs convert with `@Type(() => Number)` and set defaults as field values. The global `ValidationPipe` returns
  the converted object even without `transform` (a side effect of `whitelist`), so a route adds no pipe of its own.
- `src/common/` holds shared code, one folder per kind: `guards/`, `decorators/`, `middleware/`, `pipes/`, `swagger/`,
  `utils/`, `classes/`. **Every** guard, decorator, middleware and pipe lives there, even one only a single module uses
  today; such a guard may import that module's constants.
- Helpers used by one class are `private` methods of it _(checked for services)_, after its last public method
  _(checked)_. Helpers shared across modules go in `src/common/utils/`.
- `test/support/` (e2e doubles and helpers) mirrors `src/`'s layout, with shared types in `test/support/interfaces/`. A
  helper two e2e specs need lives there; look there before writing one.

## Imports and injection

- Across modules import with `@/` (`@/sessions/sessions.service`), never `../` _(checked in `src/`)_. `./` is for the
  same folder. Inside `test/`, `../` between test files is fine; reach `src/` through `@/`.
- Name an injected dependency after its type in camelCase, never shortened: `prismaService: PrismaService`,
  `redisService: Redis`, `jwtService: JwtService` _(checked for those three)_.
- Persist through `PrismaService` (models come from the `@repo/prisma` contract); no entity classes. Transactions call
  `db.transaction` from `@repo/prisma` directly; `PrismaService` does not re-expose it. Raw SQL (`db.execute`,
  `db.query`, `.raw`) lives only in `src/prisma/`, for what the ORM cannot express (`fsobjects` large objects in
  `FsObjectsService`) _(checked)_.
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
  Role gets follows from that. The `problems/:id` and `submissions/:id` routes also list `TEACHER`, so that a Teacher
  gets the same 404 as for a Problem or Submission that does not exist.
- A route under `classrooms/:id` puts `@ClassroomAccess()` under `@Roles`; owner-only routes use
  `@ClassroomAccess({ ownerOnly: true })` _(checked)_. Its guard checks the caller's place in the Classroom by Role (a
  Teacher in `ClassroomTeacher`, a Student in `Enrollment`; no row is 404 CLASSROOM_NOT_FOUND, another ClassroomTeacher
  on an owner-only route is 403), and with `:sectionNumber` in the path the Section (404 SECTION_NOT_FOUND) and, for a
  Student, that it is their own (403). It also documents those errors in OpenAPI. Services never check the caller's
  membership; a handler that answers Roles differently branches on `@CurrentUser().role`. The exceptions are
  `problems/:id`, with no Classroom in its path, where `ProblemsService.findAssignment` is the one access check, and
  `submissions/:id`, which checks that the Submission is the caller's own and then calls `findAssignment` too.
- Checks about other Users or Sections a request names (the moved Student, the added ClassroomTeacher, a target Section
  in the body), and rules that mix the caller with them (a ClassroomTeacher removing only themselves), stay in the
  service.
- A write to `Classroom` on an owner-only route keeps `ownerId` in its `where`: ownership may change after the check.
- When a row a service reads or writes is gone after the check (another request deleted it), give the error the guard
  would have given. When a write's `where` has a condition beyond the id, "no row" can also mean that condition failed
  (close: the Classroom is already closed): select the row before giving the error.
- Access checks take no row lock: a request that overlaps the caller's removal may still go through. Lock a row only
  when a write depends on stored values that must fit together (grading settings), or when one request writes several
  rows that another request may write too (moving or removing Students): lock them all first, ordered by `id`, so that
  the requests wait for each other instead of deadlocking. When a row that a write refers to may be deleted meanwhile,
  write without a lock and map the foreign-key violation (`isConstraintViolation`) to the error the check gives.

## Responses

- An edit or action returns no body: 200, or 204 for the `DELETE` method. A create returns only the new id, except
  creating a Section, which returns the Section because the server generates its number and Join code, and joining,
  which returns the Classroom id and Section number because the Student knows only the Join code.
- Return the facts only the API knows (`hasHealthyWorker`, `ownerId`) and let the client derive display values from them
  (whether a Submission is waiting for a Worker, points so far, `isOwner`). `score` and anything that decides access or
  a deadline comes from the API. Leave an id out of a view whose reader must not learn it (`ownerId` in the Student
  view).

## Tests

- Which tests to write is agreed per task at seams (the `tdd` skill), not one per function or class.
- Name test variables `inputX`, `mockX`, `actualX`, `expectedX` _(checked for those declared in an `it`)_. E2E tests use
  Given-When-Then comments.
