# 0008. Scores are computed from Submissions at read time, never stored

- Status: accepted
- Date: 2026-12-05

## Context

A lab Submission's score follows the Student's **current** Section assignment: moving the Student, editing the late time
or penalty, or turning late Submissions off (which zeroes late Submissions already made) all change scores without
anyone submitting. A stored Best score would have to be rewritten on every one of those events, and a missed event gives
a wrong grade with no error.

## Decision

A Submission stores its time and its Results, but no score. The API computes every score when a page asks for it: the
raw score from the Results and the test cases' **current** weights, then the penalty from the current Section
assignment. Best score, Tries, Solved and the grade totals follow from those. There is no `ProblemProgress` table for
this.

Until 2026-12-29 a Submission also stored its raw score (`rawScore`, written when judging finished). It was dropped
because changing a weight would have left every earlier score on the old one.

## Consequences

- Changing a weight changes the scores of Submissions already judged, without judging them again.
- Grade queries must stay fast: the seeder includes a large Classroom (200 Students × 30 Problems × 10 Submissions, 10
  test cases per Problem) and the gradebook query must stay under 100 ms on it.
- Measured on it on 2026-12-29: one Student's Grades take about 30 ms. The gradebook is not built yet, but a trial SQL
  query for the whole Classroom's Best scores took about 265 ms, over the limit, and for one Section about 130 ms.
  Settle this when building the gradebook.
- If it does not stay under the limit, add a stored summary then, rebuilt from Submissions, rather than updating scores
  in place.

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
