# 0005. A Classroom owner manages ClassroomTeachers; Section teachers are labels

- Status: accepted
- Date: 2026-11-25

## Context

One course at KMUTNB is often taught by several Teachers, each taking some of its Sections, and they are expected to
share one Classroom per course. Someone has to control who joins that group of Teachers. A Classroom could make every
ClassroomTeacher equal, give one of them owner powers, or give each Teacher permissions only on their own Sections.

## Decision

Each Classroom has exactly one **Classroom owner** (`Classroom.ownerId`, required), set to the creator. Only the owner
can add and remove ClassroomTeachers, delete the Classroom, and hand ownership to another current ClassroomTeacher. The
owner cannot be removed and cannot leave; any other ClassroomTeacher can leave on their own. Everything else (Sections,
Section teachers, Join codes, Enrollments, settings, closing and reopening) is open to every ClassroomTeacher. Students
are not shown who the owner is.

A **Section teacher** list on each Section records who teaches it, for display and filtering only, never for access.

`ownerId` uses `onDelete: Restrict`: a User who owns a Classroom cannot be deleted until ownership is handed over, so a
Classroom never ends up without an owner. A separate `createdById` (nullable, `onDelete: SetNull`) records who created
the Classroom and never changes; it grants nothing.

## Considered Options

- **All ClassroomTeachers equal, `createdById` as a record only.** Rejected: any ClassroomTeacher could add or remove
  others, including removing the Teacher who set the course up.
- **Owner fixed to the creator (`createdById`).** Rejected: a retiring Teacher could never pass the course on.
- **Section teachers restrict access to their Sections.** Rejected: needs rules for who assigns Sections and gains
  little among colleagues who already coordinate.
- **One handover-able owner managing ClassroomTeachers, labels for Sections.** Chosen.

## Consequences

- There is no "last ClassroomTeacher" rule: the owner is always a ClassroomTeacher and cannot be removed.
- Handing over ownership keeps the previous owner as an ordinary ClassroomTeacher; they can then leave.
- Do not add permission checks based on the Section teacher list, or extend owner-only powers, without revisiting this
  ADR.
