# NextGen Grader: project context

NextGen Grader is a university programming judge. Students upload source files, a sandboxed worker compiles and runs
them against test cases, and the result comes back live. On top of judging it has: classrooms with sections, three
grading modes, Elo-based practice recommendations, an LLM debugging chatbot, an exam mode with separate exam accounts,
Dolos plagiarism checks (exams only), and LLM problem drafting.

## Repo layout (Turborepo, Bun)

- `apps/web`: Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, Socket.IO client
- `apps/api`: NestJS, TypeScript, BullMQ, Socket.IO, Prisma client
- `packages/prisma` (`@repo/prisma`): the single Prisma 8 contract (`src/prisma/contract.prisma`) and client, shared by
  both apps
- The CMS Worker (compile/run sandbox using isolate) runs in a separate Linux VM, not in this repo's Docker setup
- Ollama runs Gemma 4 31B locally. Redis holds BullMQ queues and sessions. RustFS (self-hosted, S3-compatible) holds
  Teacher uploads such as statement PDFs, keyed by SHA-1 (ADR 0009). PostgreSQL holds everything else, including the
  judge's file bytes (`fsobjects`, addressed by SHA-1: sources, test data, outputs)
- Deployment (proxy chain, API instance count): `docs/ops/deployment.md`. Read it before touching anything keyed by
  client IP or held in process memory (rate limits, caches)
- During iteration, run scoped checks (e.g. `bunx turbo check-types lint --filter=web`); run `bun run verify` (types,
  lint, tests, and formatting) once before finishing. `verify` has no e2e: after an `apps/api` change also run
  `bun run --cwd apps/api test:e2e:parallel` (needs Docker; every spec in about a minute). While iterating, name the
  specs to run only those: `… test:e2e:parallel grades problems`. For one test, with the containers already up (any
  parallel run starts them): `bun run --cwd apps/api test:e2e:run enrollments -t "part of its name"`

## Hard constraints

- Student code and chat must never leave our servers. Never add calls to external AI APIs, external plagiarism services
  (e.g. MOSS) or third-party code-analysis services.
- Students submit in exactly one language per classroom (`Classroom.language`: `C11`, `CPP17`, `JAVA`, `PYTHON3`;
  default `CPP17`; fixed at creation).
- Time checks (deadlines, exam windows) always use the server clock, never the client's.
- Limits that matter for fairness (exam chat counts) are enforced in SQL with conditional updates, not only in
  application code or the UI.

## Domain vocabulary (use these exact names)

- **Classroom** has many **Sections**; students join a section with a 5-character `joinCode` (**Enrollment**).
- **ClassroomTeacher**: who teaches a classroom. **ExamStaff**: who runs a given exam (may be from outside the
  classroom).
- **Problem** belongs to a classroom's pool. It is not Mandatory or Optional by itself; it becomes one when assigned to
  a section, and can differ per section. `examId` set = exam-only problem.
- **SectionProblem**: a problem assigned to a section, with `problemKind` (`ProblemKind`: `MANDATORY` or `OPTIONAL`;
  always `MANDATORY` in an `ALL_MANDATORY` classroom), `position` (teacher's order), `opensAt`, `lateAfter`,
  `allowLateSubmissions`, `latePenaltyPct`.
- **Testcase**: `visibility` is `SAMPLE` (shown with statement) or `HIDDEN` (verdict only); `weight` is a relative
  number (score = `maxScore` × passed weight ÷ total weight); it may be 0, but at least one test case has weight > 0. A
  testcase edit that needs a rerun bumps `Problem.testsVersion` (ADR 0008).
- **Submission**: a lab Submission belongs to the user and the problem (not to an Enrollment or a SectionProblem); an
  exam Submission belongs to an examinee. **Result** is one row per testcase, with the program's output even when
  Hidden: whatever shows a Student a test case or a Result gets it from `TestcasesService`, which hides that.
- Every score, Tries and Solved are computed from Submissions (Results + time) at read time by `GradesService`, never
  stored, because they follow the test cases' current weights and the Student's current Section and its late settings
  (ADR 0008). Elo state (e.g. `cooldownSince`) is the Elo spec's.
- **StudentSkill**: Elo `rating` per user, classroom and tag, with `ratedCount`.
- **Exam / Examinee**: an examinee is a separate exam account (`username`, `passwordHash`) tied to a real `User`.
- **ChatThread**: lab thread = one per user per classroom; exam thread = exactly one per examinee.
- **PlagiarismCheck / PlagiarismMatch**: Dolos runs, only on exam submissions.

## Grading modes (`Classroom.gradingMode`)

- `ALL_MANDATORY`: every problem is mandatory; `mandatoryPoints` (e.g. 15) is the whole score. No optional problems
  allowed.
- `MANDATORY_AND_OPTIONAL`: total = `mandatoryPoints` + `optionalPoints`; the optional part is earned against
  `optionalTarget`.
- `MANDATORY_AND_BONUS`: `mandatoryPoints` is the total; `optionalPoints` is a separate bonus on top.
- The optional share is always proportional: best scores over `optionalTarget`, capped at `optionalPoints`. There is no
  all-or-nothing option.

## Elo practice recommender (OPTIONAL problems only, never mandatory or exam)

- Expected chance `E = 1 / (1 + 10^((D - S) / 400))`, S = student tag rating, D = problem rating.
- Recommend the top 3 closest to E = 0.65; ties go to the student's weaker tag.
- Score R from the first judged solve: try 1 = 1.0, try 2 = 0.7, try 3 = 0.4, three fails = 0. Compile errors do not
  count as tries. Each problem is rated once per student.
- `S' = S + 32 (R - E)`; `D' = D - K (R - E)` with K = 32 for the problem's first 10 rated students, then 16.
- New optional problems start at 1000 / 1200 / 1400 for EASY / MEDIUM / HARD. Changing test cases resets the rating.
- Cooldown: a problem failed 3 times (`cooldownSince` set) is not recommended again until the student has solved 2 other
  problems in the same tag, or 3 days have passed.
- Skill level is derived, not stored: `ratedCount < 3` = NOT_ENOUGH_DATA, rating < 1150 WEAK, < 1300 DEVELOPING, else
  STRONG.

## Chatbot

- Lab chat: helps debug. It may fix trivial bugs (typos, missing semicolons, wrong format) but for logic bugs it asks
  guiding questions instead of giving the answer. A code filter strips full solutions from replies; keep the unfiltered
  text in `rawContent` when the filter changed something.
- Exam chat: per-exam limits (`chatMaxMessages`, `chatFreeMessages`, `chatPenalty`, token limits, optional
  `chatSystemPrompt`). Over-long inputs are rejected without counting.
