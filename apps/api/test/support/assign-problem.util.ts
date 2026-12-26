import { ProblemKind, type ModelRow } from '@repo/prisma';
import type { SectionDto } from '@/classrooms/sections/dto';
import { PrismaService } from '@/prisma/prisma.service';
import type { E2eApp } from './interfaces';

/** Before the fake clock's start (2026-11-01T09:00Z), so the assignment is open. */
const OPENED_AT = new Date('2026-10-01T00:00:00.000Z');

/** Assigns a Problem to a Section, Mandatory and already open unless `changes` say otherwise. */
export async function assignProblem(
  e2e: E2eApp,
  classroomId: number,
  section: SectionDto,
  problemId: number,
  changes: Partial<ModelRow<'SectionProblem'>> = {},
): Promise<void> {
  await e2e.app.get(PrismaService).SectionProblem.create({
    classroomId,
    sectionId: section.id,
    problemId,
    problemKind: ProblemKind.MANDATORY,
    position: 1,
    opensAt: OPENED_AT,
    ...changes,
  });
}
