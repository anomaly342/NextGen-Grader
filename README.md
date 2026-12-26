# NextGen Grader

A programming judge for university courses. Students upload source files, a sandboxed worker compiles and runs them
against test cases, and the results appear live on the page.

## Status

Working today:

- Sign-in with Google, or with a username and password
- Classrooms and Sections, which Students join with a 5-character code
- Problem lists and statements (Markdown, math, PDFs)
- Judging in C11, C++17, Java and Python 3, with live results

Teachers' classroom management is available in the API but has no web pages yet, so local development uses seed data.

Planned: exam mode with separate exam accounts, Elo-based practice recommendations, a debugging chatbot on a locally
hosted LLM, plagiarism checks for exams (Dolos), and LLM problem drafting. Student code and chat never leave our
servers.

## How it fits together

```
Browser ──▶ apps/web (Next.js) ── /api rewrite ──▶ apps/api (NestJS) ── RPC ──▶ CMS Workers (Linux VM, isolate)
                                                     │                                │
                                                     ├── PostgreSQL ◀─────────────────┘
                                                     ├── Redis (sessions, judge queue, live events)
                                                     └── RustFS (statement PDFs)
```

| Path              | What it is                                                                    |
| ----------------- | ----------------------------------------------------------------------------- |
| `apps/web`        | Web app: Next.js (App Router), Tailwind CSS, shadcn/ui, TanStack Query        |
| `apps/api`        | API and judge queue: NestJS, BullMQ, Socket.IO                                |
| `packages/prisma` | Database contract, migrations, client and dev seeds (Prisma 8)                |
| `packages/ui`     | Shared UI components                                                          |
| `packages/lib`    | Shared client code and helpers                                                |
| `docs`            | Architecture decisions (`adr`), operations (`ops`), research and agent guides |

## Getting started

You need [Node.js](https://nodejs.org) 24 or newer, [Bun](https://bun.sh) 1.3.13 and Docker. Run every command from the
repo root unless it says otherwise.

1. Install dependencies and start PostgreSQL, Redis and RustFS:

   ```bash
   bun install
   docker compose up -d
   ```

2. Create the three environment files. All are gitignored.

   `packages/prisma/.env`: copy `packages/prisma/.env.example`; its default matches `docker-compose.yml`.

   `apps/web/.env.development`:

   ```bash
   API_INTERNAL_URL="http://localhost:4000"
   ```

   `apps/api/.env.development`:

   ```bash
   PORT="4000"
   WEB_URL="http://localhost:3000"
   DATABASE_URL="postgresql://postgres:postgres@localhost:5434/nextgen_grader"
   REDIS_URL="redis://:redis@localhost:6379"
   JWT_SECRET="<any long random string>"

   # Only needed for Google sign-in
   GOOGLE_CLIENT_ID=""
   GOOGLE_CLIENT_SECRET=""
   GOOGLE_CALLBACK_URL="http://localhost:3000/api/auth/google/callback"

   S3_ENDPOINT="http://localhost:9000"
   S3_BUCKET="nextgen-grader"
   S3_ACCESS_KEY_ID="nextgen-dev"
   S3_SECRET_ACCESS_KEY="nextgen-dev-secret"
   ```

   Each variable is described in [apps/api/README.md](apps/api/README.md#environment).

3. Generate the database types, apply the migrations and add seed data:

   ```bash
   cd packages/prisma
   bun run emit
   bun run migrate
   bun src/seeds/problems.ts
   cd ../..
   ```

   The seed is for local databases only. Running it again replaces the data it created before.

4. Start both apps:

   ```bash
   bun run dev
   ```

Open <http://localhost:3000> and sign in as the seeded Student: username `test01`, password `password123`. The API
reference is at <http://localhost:4000/reference>.

### Judging locally

Without a judge VM everything else works, but new Submissions wait in the queue. There are two ways to see them judged:

- **Fake worker**: `bun run --cwd apps/api live-check` starts a separate copy of both apps with a slow fake worker. See
  [browser checks](docs/agents/browser-checks.md).
- **Real judging**: build the VM described in [docs/ops/judge-vm.md](docs/ops/judge-vm.md), then set `JUDGE_VMS` in
  `apps/api/.env.development`.

## Commands

| Command                                    | What it does                                               |
| ------------------------------------------ | ---------------------------------------------------------- |
| `bun run dev`                              | Start the web app and the API in watch mode                |
| `bun run verify`                           | Type check, lint, unit tests and formatting check          |
| `bun run format`                           | Format every file with Prettier                            |
| `bun run --cwd apps/api test:e2e:parallel` | API end-to-end tests (needs Docker; uses its own database) |
| `bun run --cwd packages/prisma emit`       | Regenerate types after a change to `contract.prisma`       |
| `bun run --cwd packages/prisma plan`       | Plan a migration from the contract                         |
| `bun run --cwd packages/prisma migrate`    | Apply migrations                                           |

To check one workspace only: `bunx turbo check-types lint --filter=web`.

## Contributing

- Read [CODING_STANDARDS.md](CODING_STANDARDS.md), and use the names in [GLOSSARY.md](GLOSSARY.md).
- Write commits as [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), for example
  `feat(api): change username via PATCH /auth/username`.
- Open one pull request per spec. Before opening it, run `bun run verify`, and the end-to-end tests if `apps/api`
  changed.
- Coding agents start from [AGENTS.md](AGENTS.md).

## More documentation

- [Architecture decisions](docs/adr/)
- [Deployment](docs/ops/deployment.md)
- [Judge VM](docs/ops/judge-vm.md)
- [Adding a workspace package](docs/workspace-packages.md)
