# 0008. Scores are computed from Submissions at read time, never stored

- Status: accepted
- Date: 2026-12-05

## Context

A lab Submission's score follows the Student's **current** Section assignment: moving the Student, editing the late time
or penalty, or turning late Submissions off (which zeroes late Submissions already made) all change scores without
anyone submitting. A stored Best score would have to be rewritten on every one of those events, and a missed event gives
a wrong grade with no error.

## Decision

A Submission stores only its raw score (weights passed, before any penalty) and its time. Best score, Tries, Solved and
the grade totals are computed by the API when a page asks for them, using the current Section assignment. There is no
`ProblemProgress` table for this.

## Consequences

- Grade queries must stay fast: the seeder includes a large Classroom (200 Students × 30 Problems × 10 Submissions) and
  the gradebook query must stay under 100 ms on it.
- If it ever does not, add a stored summary then, rebuilt from Submissions, rather than updating scores in place.
