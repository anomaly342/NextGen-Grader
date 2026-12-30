# Coding standards

Read at review time. Every rule here is a judgement call. Layout and naming rules that can be checked by a machine live
in `.claude/rules/` and the linters, so they're not repeated here.

## All TypeScript (apps/api, apps/web, packages/*)

### Scope

- Every new export has a caller in the same change. A ticket naming a helper or component states a need, not a file to
  make. Clients, wrappers and endpoint maps arrive with their first caller.
- A function called once whose only job is to hold a callback's body (a validator, an `onSuccess`) is written inline in
  that callback instead.
- A component or function that only fixes some props or arguments of another is written out at its call sites instead.
  That includes a method that only builds an exception (`new NotFoundException({ code, message })`): throw it where it
  happens, and a function that only wraps one `.includes()` (`isInProgress(status)`). It earns its own name when it adds
  behaviour.
- A private method or module-level helper with one caller is written inline in that caller. It stays separate when the
  caller would grow past about 20 statements or mix levels of abstraction.
- What is generic by nature stays generic: an infrastructure service takes a key (`S3Service.openFile(key)`, not
  `openStatementPdf`) and a shared UI piece takes data (`PageBreadcrumb items`, not `ProblemBreadcrumb problem`). The
  feature that calls it builds the key or the items.

### Types and data

- Every function declares its parameter and return types; a shape used twice gets a named type.
- Make impossible states unrepresentable. Flags that together describe one state are one enum (`GRADE_STATUS`); fields
  that are null together are one nullable object (`optional: { points, target, share } | null`).
- Wrap a primitive that stands for a domain concept in its own type.
- A type mirroring a Prisma model derives from `ModelRow<'Model'>` (`ModelRow<'User'>['id']`,
  `Pick`/`Omit<ModelRow<'User'>, …>`), imported from `@repo/prisma` where it's used. Keep the column's name.
- A type describing a library's value comes from that library, directly or through the package that wraps it. Accept a
  hand-written one only after searching the library's `.d.ts` for its members.
- A Prisma enum is used by its name from `@repo/prisma`, as a type (`role: Role`) and as values (`Role.TEACHER`,
  `Object.values(Role)`), not through a column (`ModelRow<'User'>['role']`). `apps/web` and `packages/lib` import values
  from `@repo/prisma/enums`, because `@repo/prisma` loads the database client. A new enum in the contract gets both
  exports in `packages/prisma/src/enums.ts`.
- A back-relation in the contract is named after what it holds (`sectionTeachers SectionTeacher[]`).
- Mark data that doesn't change `readonly`, and literal tables `as const`.
- Numbers with meaning are named constants (limits, windows, lengths). Tests may pin literal values on purpose: flag
  only a test literal that silently duplicates a constant the test is about.

### Functions

- One purpose each, roughly under 20 statements, at one level of abstraction.
- Name starts with a verb. Boolean-returning: `isX` / `hasX` / `canX`. Boolean variables read the same way.
- Prefer early returns and `map` / `filter` / `reduce` over nested blocks. Several results from the same list (sums per
  kind) come from one loop, not one pass each. Arrow functions for one-liners, named functions otherwise.
- Sibling calculations have the same signature shape: `getMandatoryShare` and `getOptionalShare` both take plain numbers
  and return a number, and the caller builds the object around them.
- A function takes the values it uses, not the object that holds them: `formatLimits(timeLimitMs, memoryLimitMb)`, not
  `formatLimits(problem)`. A component may take a `Pick` of a model.
- Default parameter values rather than `null` / `undefined` checks.
- An object a function computes (a form validator's result, a mapper's output) reads at a glance. A short ternary for a
  key is fine. When a key's condition takes a second read, build the object with `if`s and one final `return`, and leave
  a key out instead of setting it to `undefined`.
- Every local name earns its place. A query or value used once to build the next one goes inline, except an awaited one:
  that gets its own `const` before the call that takes it _(checked, `expect(await …)` aside)_. Destructure the fields
  you use (`const { sort, order } = option`) and keep their names; when they clash with another binding, remove the
  binding that is not needed rather than aliasing (`sort: chosenSort`).
- Complete words, not abbreviations, except standard ones (`API`, `URL`, `i`, `j`, `err`, `ctx`, and `req`, `res`,
  `next` in middleware and guards).

### Classes and modules

- Small, single-purpose classes: under 10 properties.
- Composition over inheritance. Extending a framework class through its documented hooks (for example NestJS's
  `BaseExceptionFilter`) is fine.
- JSDoc on every exported class, function and public method.

### Exceptions

- Throw for what you don't expect. Catch only to recover from an expected case or to add context; everything else goes
  to the framework's handler (Nest's global handler, the QueryClient's `onError`).

### Tests

- Arrange-Act-Assert (unit) / Given-When-Then (e2e).
- Expected values come from the spec or a known-good literal, never recomputed the way the code computes them.

## apps/web only

- Destructure a hook's result under the names it returns (`const { finishSetup, isBusy, error } = …`). Alias only when
  two names in scope clash (`useLogout`'s `isBusy: isLoggingOut` beside another hook's `isBusy`).
- A pure helper inside a component file is a module-level function that takes component state as parameters
  (`isShowingErrors(meta, hasTriedSubmit)`). The component body holds hooks, event handlers and JSX only.
- A query hook takes every request value as a parameter (`useClassrooms(query)`) and returns TanStack's fields under
  their own names, `refetch` included. Reading or writing URL state (`useQueryStates`) and an effect that reacts to the
  data live in the component, not in the query hook.
- Name a module and its exports after the resource or route it serves (`lib/classrooms.ts`, `useClassrooms`), not the
  page's title ("My Classrooms"). One `lib/` module per area holds that area's rules; a helper that is not about the
  area (JSON parsing, storage) lives with what needs it (`parseJsonObject` in `hooks/use-local-storage.ts`).
- A component shadcn has is added with `bunx shadcn@latest add <name>` in `packages/ui`. Local edits to it stay small
  and each has a reason (a lint rule, a repo UI rule); a lookalike written by hand is replaced by the shadcn one.

## apps/api only

- A route belongs to the module of what it returns, not of its URL: `GET /problems/:id/submissions` is in
  `SubmissionsController`, its query in `SubmissionsService`.
- Validate request input in DTO classes, not inside functions. A DTO checks each field on its own with class-validator's
  built-in decorators; it has no custom validator decorators. A rule that ties several fields together, or that needs
  stored values (a PATCH merged with the current row), is a private service method that the service runs before writing,
  and it throws with a `code`.
