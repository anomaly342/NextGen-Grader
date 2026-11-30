---
paths:
  - 'packages/prisma/**'
---

# Database (packages/prisma, Prisma 8)

- There is one contract, `src/prisma/contract.prisma`, shared by web and api. To change the schema, run these in
  `packages/prisma`:
  1. Edit `contract.prisma`, aligning new lines by hand (`prisma contract format` realigns every model).
  2. `bun run emit` regenerates `contract.json` / `contract.d.ts`. Both are gitignored; CI emits them itself.
  3. `bun run plan --name <short_change_name>` writes a migration under `migrations/app/`. Commit it. If the plan would
     lose data it refuses; answer with `--rename old:new` or `--delete <Model>`.
  4. Last, after review: until this step, rename by deleting the planned migration and its snapshot and planning again
     (drop the e2e database if it ran the old one; the e2e setup creates it again). `bun run migrate` applies it to
     `DATABASE_URL` and advances the `db` ref (`migrations/app/refs/db.json`). To migrate another database without
     moving the ref (e.g. the e2e one): `bunx prisma db migrate --db <url> --yes`.
- Every model has `updatedAt temporal.UpdatedAt` and `createdAt DateTime @default(now())`.
- Do not add fields that can be derived from other fields on the same row (e.g. a stored skill level that follows from
  `rating` and `ratedCount`). Compute them in code instead. Ask before adding denormalized data.
- Add a short `//` comment on any field whose meaning is not obvious from its name, including units
  (`timeLimit // seconds`, `memoryLimitMb`).
- Pick `onDelete` on purpose: `Cascade` for owned children (sections, testcases, results), `SetNull` for "who did it"
  links (`assignedById`, `createdById`). Never cascade-delete submissions from a user deletion without asking.
- Index foreign keys that are filtered on (`@@index([classroomId])`, `@@index([examId, problemId])`).
- Keep enum values UPPER_SNAKE. Enum names (Role exists; use these names for the rest): Role, GradingMode, Semester,
  ProblemKind, Difficulty, Language, RecommendationReason, ChatRole, Verdict, CheckStatus, SubmissionStatus.
- `src/index.ts` exports only DB-derived types: `ModelRow`, `ModelCreateInput`, each enum (value and type), and, for a
  model with server-only columns (a hash, an id from another service), one type of the columns safe to send to a client,
  named after the model and picked, not omitted (`User`; next `Examinee`). Every other model is used as `ModelRow<'X'>`,
  or a `Pick` of it, directly. Apps do not redefine these types.
- The exception is the pair an `orderBy` shared by several models needs, since `apps/api` cannot import the ORM's types:
  `ModelOrderAccessor<'X'>` (what the callback receives; `Pick` the columns the models share) and `OrderByItem` (what it
  returns). `src/index.ts` exports them too; never hand-write their shape.
- `fsobjects` is the CMS-compatible file table (`digest` = SHA-1 hex, `loid` = Postgres large object). Do not rename it.
- Change shared databases only through migrations.
