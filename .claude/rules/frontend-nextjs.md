---
paths:
  - 'apps/web/**/*.{ts,tsx,css}'
  - 'apps/exam/**/*.{ts,tsx,css}'
  - 'packages/ui/**/*.{ts,tsx,css}'
---

# Frontend

See [ADR 0002](../../docs/adr/0002-two-next-apps-shared-client.md).

## Apps

- `apps/web` is the Classroom site. Route groups do not appear in the URL.
  - Public: `/login`, `/setup`
  - Student: `/classrooms`, `/classrooms/[classroomId]/sections/<section number>/...`, `/problems/[problemId]`,
    `/problems/[problemId]/submissions`, `/submissions/[submissionId]`. `/classrooms/[classroomId]` and a Section number
    that is not the Student's own redirect to their own Section.
  - Teacher (no pages yet): `/manage/classrooms`, `/manage/classrooms/...`
  - Each tree serves one Role. A Teacher on `/classrooms...` is sent to `/account` until the `/manage` pages exist, then
    to `/manage/classrooms`. From then on a Student on `/manage...` is sent to `/classrooms`.
- `apps/exam` is the exam site. One deployment serves each Classroom-year host (`data2026.grader.com`). Pages: `/login`,
  `/problems/[problemId]`. No Classroom or Teacher routes.
- Middleware on `apps/web` calls `GET /auth/me` via the server-only client: no session or 401 → `/login?next=<path>`;
  credential setup unfinished → `/setup`; a finished User on `/login` or `/setup` → `/`. It does not handle an Examinee.
  On `/classrooms/<id>`, `…/sections/<n>` and `…/sections/<n>/<tab>` it also keeps a Student on their own Section, on
  that tab (Overview when none), with one `GET /classrooms/:id/my-section`; when that fails it rewrites to the Section
  route, which shows not-found or the error page. The Section layout loads only the frame (`GET /classrooms/:id`); each
  tab's page loads its own data (Overview, People and Problems share the layout's `GET /classrooms/:id` through
  `'use cache: private'`, and People also calls `GET /classrooms/:id/teachers` and
  `GET /classrooms/:id/sections/:n/students`; Problems calls `GET /classrooms/:id/sections/:n/problems`), so a tab click
  loads that tab only. Hide the Practice tab when the Classroom is all-mandatory.
- The exam-room network does not route to the Classroom host. That filter is outside this repo.

## Data

- Shared UI is `packages/ui`. Components take props. They do not fetch. shadcn lives under `packages/ui`. Area
  components are grouped by area (`dashboard/dashboard-list.tsx`).
- What belongs in `packages/lib`, in `@repo/prisma` or in the app: `.claude/rules/shared-lib.md`. Read it before adding
  a helper or a type.
- Clients use relative URLs. They do not know the Nest host. Each app's `next.config` rewrites `/api` to Nest `/api/v1`
  and proxies the socket. No `app/api` proxy route handlers. The apps do not import each other.
- Middleware and server components use the app's server-only client (`apps/web/src/lib/server-client.ts`). It reads
  `API_INTERNAL_URL` and forwards the request's cookies. Server components fetch and pass props.
- In client components, server state goes through TanStack Query via the browser client. No `fetch` in components.
- Each query and mutation lives in its own hook, `apps/web/src/hooks/use-<action>.ts`, not inline in a component
  (enforced by ESLint). A query hook takes its request values as parameters (`useClassrooms(query)`); the component owns
  URL state and passes it in. The hook returns named fields (`{ login, isBusy, error }`), never TanStack's whole result
  object. Use `mutate`; reach for `mutateAsync` only when the caller awaits the result. Pass TanStack's fields through
  under their own names (`isPending`, `isSuccess`, `isError`, `refetch`). A new name is only for a value the hook
  derives (`isBusy: isPending || isSuccess` while the page navigates away).
- Each piece of server data has one owner: a server component or a query, never both on one page. After a mutation,
  refresh the owner: `router.refresh()` for server-component data, `invalidateQueries` for query data.
- The browser client handles auth errors in one place: 401 `NOT_SIGNED_IN` → `/login?next=<current>`, 403
  `CREDENTIAL_SETUP_REQUIRED` → `/setup`.
- Username and password rules come from `packages/lib`, shared with the API. The API has the final say.
- Query keys are arrays starting with the resource: `['classroom', id]`, `['submissions', { problemId }]`.
- Socket events land in the Query cache: `setQueryData` when the event carries the full data, `invalidateQueries` when
  it only says something changed. One subscription hook per resource (`useSubmissionEvents(submissionId)`) lives in
  `packages/lib` beside the socket; on reconnect it invalidates its resource's queries to catch missed events.
  Components read from Query only.
- Switch on the backend's error `code`, not on message text. Keep a map from code to user-facing text. Compare against
  `AUTH_ERROR_CODE` from `@repo/lib/auth/error-codes` or `API_ERROR_CODE` from `@repo/lib/api/error-codes`, the two
  lists the API throws with. Only codes in `AUTH_ERROR_CODE` are auth errors.
- Show times in Asia/Bangkok; send and receive ISO UTC.
- Never compute anything that decides access, deadlines or scores on the client; show what the API returns. Deadline
  countdowns are display only.

## State

- Put state in the URL when a link or the back button should restore it (tab, filters, page, chosen Section). URL state
  uses `nuqs` (its `NuqsAdapter` is in `src/app/providers.tsx`).
- Everything else is local `useState` / `useReducer`. No global store.
- With `cacheComponents: true`, navigating away keeps client routes mounted inside `<Activity mode="hidden">`. A modal
  or mutation that stays busy until navigation (`isPending || isSuccess`) must close and reset in a `useEffect` cleanup
  when leaving the route.

## Forms

Reference implementation: `apps/web/src/components/common/form/` and `apps/web/src/components/setup/setup-card.tsx`.
Read those files for field props and markup; use TanStack Form's own state for everything below rather than hand-rolled
validity or touched flags.

- Every form uses TanStack Form (`@tanstack/react-form`) through a form hook made with TanStack's `createFormHook` and
  the shared contexts in `src/contexts/form-context.ts`. Credential forms use `useCredentialForm` and
  `withCredentialFieldGroup` from `components/common/form/credential-form.ts`; another kind of form (create classroom)
  gets its own hook with its own field components, not more fields on the Credential one. Pass a `formId` (`'setup'`,
  `'change-password'`); every input id is `<formId>-<field name>`, so two forms on one page never share an id.
- Every Credential input goes through `CredentialField` (`components/common/form/credential-field.tsx`), which owns
  field-error visibility, `aria-invalid`/`aria-describedby`, submit-error clearing/focus, and optional
  `reserveMessageSpace` (prevents layout shift when live status/error messages toggle). Never copy error-display logic
  into individual forms. Reuse the field groups in `components/common/form/`:
  - `UsernameField` (`username-field.tsx`) for username input + live availability check (`useCheckUsername`);
  - `NewPasswordFields` (`new-password-fields.tsx`) for a new password and its confirmation.
- Validation is one form-level `validators.onChange` returning `{ fields: { <name>: text | undefined } }`, so every
  change checks every field (a field-level validator only runs when its own field changes, leaving untouched fields
  "valid"). For Credentials it calls `@repo/lib/auth/credential-rules` (`getUsernameError`, `getPasswordError`,
  `getConfirmPasswordError`), which return the finished message or `undefined`. Field-level async validation is used
  only for the live username check.
- Submit button: `<form.Subscribe selector={(s) => s.isValid && !s.isPristine}>` → `disabled={!canSubmit || isBusy}`.
  When a form includes `UsernameField`, also include `&& !s.isFieldsValidating` in the selector **and** disable while
  `isFetching` from `useCheckUsername()` is true (`@tanstack/form-core@1.33.5` `isFieldsValidating` can flip `false`
  early during debounced re-edits, so `isFetching` keeps submit disabled while a check is in flight). Note that
  `setSubmitError` sets `errorMap.onSubmit`, which turns `s.isValid` to `false`; a form that stays submittable for
  immediate retry after a server error must check its own ready condition in the selector (and clear stale `onSubmit`
  before `form.handleSubmit()`) instead of gating on `s.isValid`.
- Read form state with `useSelector`, not the deprecated `useStore`.
- Submit through a TanStack Query mutation. On `ApiError`, a code tied to one field (`USERNAME_TAKEN`) is one call:
  `setSubmitError(form, 'username', getErrorMessage(error.code))` (from `src/lib/form.ts`). Anything else shows above
  the form via `getErrorMessage(code)`.

## Loading and errors

- Each route segment has `loading.tsx` and `error.tsx`. They render `PageLoading` and `PageError` from
  `apps/web/src/components/common/` (`PageError` takes the route's title and Next's `retry`). Where the design draws its
  own loading or error state (`/problems/[problemId]`), they render that.
- Form errors show inline in the form. Mutation errors outside a form show as a toast (shadcn `sonner`).

## Seeing a change in the browser

Before reading a Claude Design link or checking a page by eye, read `docs/agents/browser-checks.md`.

## Uploads

- Submission upload accepts only the Classroom language's extension (`SOURCE_FILE_EXTENSION`), max 64 KB, checked before
  sending. There is no in-browser code editor.
- Show live status from the socket: Queued → Compiling → Evaluating → result.

## UI style

- White theme. Background `#f6f7f9`, surfaces `#ffffff`, ink `#161d2b`, muted `#5a6477`, brand `#2449b8`. Good
  `#16794a`, warning `#9a5b00`, bad `#b3332c`. Optional-problem accent `#d0612a` (`optional`, tint `optional-muted`
  `#f6e3d8`), segmented-control track `toggle-track` `#f1f3f6`, row divider `divider` `#eef0f3`, empty-state icon circle
  `icon-well` `#eef1f7`. Colours come from the tokens in `packages/ui/src/styles/globals.css`, not hex values in
  classes; a new colour gets a token there.
- Font: IBM Plex Sans for UI (IBM Plex Sans Thai for Thai text), JetBrains Mono for code and join codes.
- Use shadcn/ui components. One `packages/ui` lacks is added with `bunx shadcn@latest add <name>` there (then rewrite
  its imports to `@repo/ui/<name>` and run `bunx prettier --write` on the added files), never written by hand. Hierarchy
  comes from type weight and color, not from boxes inside boxes. Cards: 12px radius, soft shadow, no thick borders, no
  gradient backgrounds, no emoji, no left-border accent cards.
- Touch targets at least 44px, except the sidebar's rows (38px, `md` and up only). Every page works at 390px wide; wide
  tables scroll inside their own container.
- Use real `<button>`, `<a>`, `<label>` + `<input>`; icon-only buttons need `aria-label`. Text contrast 4.5:1.
- Copy is short and plain. Verdict names shown to users: Accepted, Partial, Wrong answer, Time limit, Memory limit,
  Runtime error, System error.

## Components

- App code lives under `src/`: `src/app`, `src/components`, `src/contexts`, `src/hooks`, `src/lib`, `src/providers`, and
  `src/proxy.ts`. Unit tests live in `src/tests`, importing what they test through `@/` _(checked by `bun run lint`)_.
  `localStorage` goes through `useLocalStorage` (`src/hooks/use-local-storage.ts`) _(checked)_. Config files
  (`next.config.ts`, `tsconfig.json`, `eslint.config.mjs`) and `public/` stay at the app root. `@/` points at `src/`.
- Components used by more than one area live in `src/components/common/` (a module of several files gets its own folder,
  `common/form/`). React contexts live in `src/contexts/`. Name a module after what it covers (`credential-form`), not
  after the app (`app-form`).
- Pages are server components that render client components for interactive parts. Put `'use client'` on the smallest
  interactive piece.
- Named exports. Kebab-case file and directory names (`auth-wizard/login-form.tsx`).
- String-literal unions instead of TS `enum` (`type SkillLevel = 'WEAK' | 'DEVELOPING' | ...`).
- Tailwind is mobile-first: base classes for 390px, `md:` / `lg:` for wider.
