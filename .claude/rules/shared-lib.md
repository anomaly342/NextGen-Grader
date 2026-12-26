---
paths:
  - 'packages/lib/**/*.{ts,tsx}'
---

# Shared code (packages/lib)

- Holds pure helpers, the API client, and shared hooks. It is not a type exporter: DB-derived types (`User`) come from
  `@repo/prisma`, and app-only helpers live in the app that uses them (`parseUser` in `apps/web/src/lib/`). The shape of
  an API answer that code here works on (`Submission`) is declared beside that code, its fields taken from
  `@repo/prisma`.
- A domain term's defining constants stay together here (a Join code's length and alphabet), even when one app uses only
  some of them.
- Domain display logic (score text for each grading mode, level badges) lives here, with unit tests.
- Every shared React hook lives in `src/hooks/use-<name>.ts`, whatever area it is about; the pure code it calls stays in
  that area's folder.
- Before changing the API client, the socket or an error-message map, read **Data** in
  `.claude/rules/frontend-nextjs.md`.
