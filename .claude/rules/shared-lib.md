---
paths:
  - 'packages/lib/**/*.{ts,tsx}'
---

# Shared code (packages/lib)

- Holds pure helpers, the API client, and the socket. It is not a type exporter: DB-derived types (`User`) come from
  `@repo/prisma`, and app-only helpers live in the app that uses them (`parseUser` in `apps/web/src/lib/`).
- A domain term's defining constants stay together here (a Join code's length and alphabet), even when one app uses only
  some of them.
- Domain display logic (score text for each grading mode, level badges) lives here, with unit tests.
- Before changing the API client, the socket or an error-message map, read **Data** in
  `.claude/rules/frontend-nextjs.md`.
