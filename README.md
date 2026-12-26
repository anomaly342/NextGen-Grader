# NextGen Grader

A programming judge for university courses. Students upload source files, a sandboxed worker compiles and runs them
against test cases, and the results appear live, one test case at a time.

Built for King Mongkut's University of Technology North Bangkok (KMUTNB).

- [Features](#features)
- [How it works](#how-it-works)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Judging submissions](#judging-submissions)
- [Development](#development)
- [Documentation](#documentation)

## Features

Available now:

- **Sign-in** with a university Google account, or with a username and password after the first sign-in.
- **Classrooms** split into sections. Students join a section with a five-character code.
- **Problems** with Markdown and math statements, PDF statements, sample test cases and hidden test cases.
- **Judging** in C11, C++17, Java and Python 3. Each classroom uses one language.
- **Live results** over WebSocket, with a verdict, time and memory for each test case.
- **Section deadlines** with open times, late times and late penalties.
- **Three grading modes**: all mandatory, mandatory and optional, or mandatory and bonus.

The web app currently covers the student side. Teachers can manage classrooms, sections and enrollments through the API,
but have no pages yet.

Planned:

- Teacher pages, including problem creation
- Practice recommendations based on Elo ratings
- A debugging chatbot and problem drafting, both on a locally hosted model
- An exam site with separate exam accounts
- Plagiarism checks on exam submissions, using Dolos

Student code and chat never leave the university's servers, so the project uses no external AI, plagiarism or
code-analysis services.

## How it works

```mermaid
flowchart LR
  Browser -->|pages, /api, WebSocket| Web[Next.js web app]
  Web -->|rewrites /api| API[NestJS API]
  API --> Postgres[(PostgreSQL)]
  API --> Redis[(Redis)]
  API --> RustFS[(RustFS)]
  API -->|judging jobs| Workers[CMS Workers in a Linux VM]
  Workers -->|source and test files| Postgres
```

| Part        | Role                                                                                 |
| ----------- | ------------------------------------------------------------------------------------ |
| Web app     | Next.js, React, Tailwind CSS, shadcn/ui, TanStack Query                              |
| API         | NestJS, Prisma, BullMQ, Socket.IO                                                    |
| PostgreSQL  | All application data, plus the files the judge reads and writes                      |
| Redis       | Sessions, the judging queue, and live events between API instances                   |
| RustFS      | S3-compatible storage for statement PDFs                                             |
| CMS Workers | Compile and run submissions in the [isolate](https://github.com/ioi/isolate) sandbox |

The repository is a Turborepo monorepo with Bun workspaces:

```text
apps/
  api/        NestJS API
  web/        Next.js web app
packages/
  lib/        Shared helpers, API client and socket client
  prisma/     Database schema, migrations, client and seeds
  ui/         Shared UI components
docs/         Decision records, operations guides and research
```

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 24 or newer
- [Bun](https://bun.sh) 1.3.13
- [Docker](https://www.docker.com) with Compose

You do not need the judge VM to run the app. Without it, new submissions wait in the queue.

### 1. Install dependencies

```bash
git clone https://github.com/anomaly342/NextGen-Grader.git
cd NextGen-Grader
bun install
```

### 2. Start PostgreSQL, Redis and RustFS

```bash
docker compose up -d --wait postgres redis rustfs
```

### 3. Create the environment files

These files are ignored by git.

`packages/prisma/.env`: copy the example, which already matches `docker-compose.yml`.

```bash
cp packages/prisma/.env.example packages/prisma/.env
```

`apps/api/.env.development`:

```ini
PORT=4000
WEB_URL=http://localhost:3000
JWT_SECRET=replace-with-a-long-random-string

DATABASE_URL=postgresql://postgres:postgres@localhost:5434/nextgen_grader
REDIS_URL=redis://:redis@localhost:6379

S3_ENDPOINT=http://localhost:9000
S3_BUCKET=nextgen-grader
S3_ACCESS_KEY_ID=nextgen-dev
S3_SECRET_ACCESS_KEY=nextgen-dev-secret

# Needed only for Google sign-in
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:3000/api/auth/google/callback
```

The web app needs no file: it looks for the API at `http://localhost:4000` by default.

### 4. Prepare the database

```bash
cd packages/prisma
bun run emit                  # generate the database types
bun run migrate               # apply migrations
bun src/seeds/problems.ts     # add sample classrooms, problems and submissions
cd ../..
```

The seed is for local databases only. Running it again deletes and recreates the seeded data.

### 5. Run the app

```bash
bun run dev
```

| URL                               | What it is     |
| --------------------------------- | -------------- |
| <http://localhost:3000>           | Web app        |
| <http://localhost:4000/reference> | API reference  |
| <http://localhost:9001>           | RustFS console |

Sign in with the seeded student account: username `test01`, password `password123`.

## Configuration

API variables:

| Variable                                   | Purpose                                                                               |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| `PORT`                                     | Port the API listens on. Defaults to 3000, which clashes with the web app, so set it. |
| `WEB_URL`                                  | Origin allowed by CORS                                                                |
| `JWT_SECRET`                               | Signs session records                                                                 |
| `DATABASE_URL`                             | PostgreSQL connection                                                                 |
| `REDIS_URL`                                | Redis connection                                                                      |
| `S3_ENDPOINT`, `S3_BUCKET`                 | Location of uploaded files                                                            |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Credentials for uploaded files                                                        |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth client                                                                   |
| `GOOGLE_CALLBACK_URL`                      | OAuth redirect URL. It must go through the web app's `/api` path.                     |
| `JUDGE_VMS`                                | Judge workers, as `host:firstPort:count`, separated by commas. Optional.              |
| `JUDGE_BATCH_SIZE`                         | Test cases sent to a worker per request. Defaults to 1.                               |

The web app reads `API_INTERNAL_URL`, the address its server uses to reach the API.

Google sign-in accepts only `@email.kmutnb.ac.th` and `@kmutnb.ac.th` accounts. New users are students; to make someone
a teacher, follow [Change a user's role](docs/ops/end-user-session.md).

## Judging submissions

**To judge real code**, build the Linux VM described in [Judge VM](docs/ops/judge-vm.md), then add its workers to
`apps/api/.env.development`:

```ini
JUDGE_VMS=192.168.56.10:26000:3
```

> [!WARNING] Worker ports have no authentication or encryption. Allow connections from the API hosts only.

**To see live results without a VM**, run the app against a fake worker:

```bash
bun run --cwd apps/api live-check
```

This starts a separate copy at <http://127.0.0.1:3123> with its own database. Press Ctrl+C to stop it and delete its
data.

## Development

Run these from the repository root:

| Command                                    | What it does                                 |
| ------------------------------------------ | -------------------------------------------- |
| `bun run dev`                              | Start the API and web app in watch mode      |
| `bun run verify`                           | Check types, lint, unit tests and formatting |
| `bun run test`                             | Run unit tests                               |
| `bun run --cwd apps/api test:e2e:parallel` | Run the API end-to-end tests (needs Docker)  |
| `bun run format`                           | Format every file                            |
| `bunx turbo check-types lint --filter=web` | Check a single workspace                     |

To change the database, edit `packages/prisma/src/prisma/contract.prisma`, then run these in `packages/prisma`:

```bash
bun run emit                       # regenerate types
bun run plan --name add_example    # create a migration
bun run migrate                    # apply it, after review
```

### Contributing

1. Read the [coding standards](CODING_STANDARDS.md), and use the terms in the [glossary](GLOSSARY.md).
2. Write commit messages as [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), for example
   `feat(api): change username via PATCH /auth/username`.
3. Run `bun run verify` before opening a pull request. After an API change, run the end-to-end tests too.

A pre-commit hook checks the workspaces you changed. CI runs type checks, lint, unit tests and end-to-end tests on every
pull request.

## Documentation

- [Glossary](GLOSSARY.md): what each domain term means
- [Architecture decisions](docs/adr/): why the system is built this way
- [Deployment](docs/ops/deployment.md): production assumptions and open questions
- [Judge VM](docs/ops/judge-vm.md): building, checking and load-testing the judge
- [Workspace packages](docs/workspace-packages.md): adding a shared package

## License

No license has been granted. All rights reserved.
