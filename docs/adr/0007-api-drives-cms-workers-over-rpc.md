# 0007. The API drives CMS Workers directly over their RPC, sharing our `fsobjects` table

- Status: accepted
- Date: 2026-12-05

## Context

Judging runs on the CMS Worker (isolate sandbox) in a separate Linux VM. A Worker speaks a small JSON-over-TCP RPC
(`execute_job_group`), runs one job group at a time, refuses new work while busy instead of queueing it, and reads and
writes file bytes through CMS's `FileCacher`, whose only configurable backend is a PostgreSQL `fsobjects` table (SHA-1
`digest`, large-object `loid`). It needs no other CMS service.

## Decision

The API is the scheduler. A BullMQ job per Submission sends one compilation job, then **one evaluation job per test
case** (batch size is a config value, default 1), to Workers listed in `JUDGE_VMS` (`host:firstPort:count`, one entry
per VM). The API tracks in memory which Workers it is waiting on; a Worker's "busy" refusal means "try another Worker",
not a failure, so several API instances need no shared lock. Workers connect to the same Postgres as the API and use our
`fsobjects` table.

## Considered Options

- **Patch the Worker to read files from a shared directory.** Rejected: we would maintain a fork of CMS.
- **Run CMS's own EvaluationService.** Rejected: it needs CMS's whole contest schema.
- **Redis lock per Worker.** Rejected: the Worker's own refusal already prevents double use.
- **Whole Submission in one job group.** Rejected: the Student sees nothing until every test case is done, and one
  Submission cannot use several free Workers (shown by a throwaway simulation during design).

## Consequences

- `fsobjects` must keep CMS's exact columns and large-object storage. Do not rename or reshape it.
- The Worker RPC has no authentication or TLS: its ports must be reachable only from the API hosts.
- A refusal is recognised by the text of the Worker's error, so the CMS version is pinned (`docs/ops/judge-vm.md`).
- Judging cannot run in CI; its e2e tests run only where `JUDGE_VMS` is set.
