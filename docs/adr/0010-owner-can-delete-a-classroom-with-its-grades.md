# 0010. The Classroom owner can delete a Classroom with its grades

- Status: accepted
- Date: 2026-12-29

## Context

Spec #31 let the Classroom owner delete only a Classroom without Enrollments, "so that a real course is only ever
closed, never wiped". That check misses Submissions: a lab Submission belongs to the User and the Problem and outlives
the Enrollment, so a Classroom whose Students were all removed passes the check and then fails on the Submissions'
foreign key. Either delete has to refuse a Classroom with Submissions too, or it has to erase them.

## Decision

The Classroom owner may delete any Classroom of theirs, open or closed, together with everything in it: Sections,
Enrollments, Problems, test cases, Submissions and Results. Scores are computed from Submissions and stored nowhere else
(ADR 0008), so the grades are erased as well, and nothing in the app brings them back. This replaces the rule in #31.

Its files are erased too: sources, test cases and program outputs in `fsobjects`, and statement PDFs in RustFS. Files
are keyed by content and may be shared, so one that anything else still uses is kept. The delete's transaction saves the
list of files, and a background job removes them in batches after the commit: a large Classroom has too many large
objects to remove in one transaction, and RustFS cannot take part in it.

The page guards against a mistake: it shows how many Students, Problems and Submissions will be erased, and Delete stays
disabled until the owner types the course code.

The foreign keys from Submission to Problem and to User stay `onDelete: Restrict`. Deleting a Classroom removes its
Submissions explicitly, in one transaction, so no other delete can erase a Student's work by cascade.

An Enrollment holds no work, so since 2026-12-30 its foreign keys to Classroom, Section and User are `Cascade` (they
were `Restrict`). A Section with Students still cannot be removed: the API checks for Enrollments while it holds a lock
on the Section.

## Considered Options

- **Refuse while there is any Enrollment or Submission; close it instead.** No grade can be lost, but a Classroom with
  one trial Submission could never be deleted.
- **Delete everything after a typed confirmation.** Chosen.

## Consequences

- An owner can destroy a finished course's grades. Only a database backup restores them.
- Closing stays the normal end of a course, and any ClassroomTeacher can do it.
- The files disappear shortly after the Classroom, not at the same moment.
- Compiled programs, which the CMS Workers write to `fsobjects`, stay behind: no row says which Submission they came
  from.
