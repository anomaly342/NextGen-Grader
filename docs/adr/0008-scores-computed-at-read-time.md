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

## Test case edits (for Spec C, not built yet)

Decided 2026-12-28, for when Teachers can edit test cases:

| The Teacher                                              | Rerun the Problem's Finished Submissions?  |
| -------------------------------------------------------- | ------------------------------------------ |
| adds a test case, or changes its input, output or limits | Yes                                        |
| changes a weight                                         | No: the score follows the current weights  |
| switches a test case between Sample and Hidden           | No: only what the Student is shown changes |
| deletes a test case                                      | No: its Results are deleted with it        |

- Reruns go through BullMQ, queued after the edit's transaction has committed, never inside it.
- Only an edit that needs a rerun bumps `Problem.testsVersion`. A Submission with an older `testsVersion` still needs
  its rerun, so a cron job can find those whose queueing was lost.
- Until its rerun, a Submission counts a test case it never ran as not passed.
- Still to design: a User may have only one Submission in progress (`Submission_userId_in_progress`), so several reruns
  of one User cannot all be `QUEUED`, and a rerun must not block their uploads. The queue takes older Submissions first,
  so reruns need a lower priority than new Submissions.
