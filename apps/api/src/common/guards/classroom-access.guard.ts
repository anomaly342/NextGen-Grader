import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { Role, type ModelRow } from '@repo/prisma';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CLASSROOM_ACCESS_KEY } from '@/common/decorators/classroom-access.constants';
import type { ClassroomAccessOptions } from '@/common/decorators/interfaces/classroom-access-options.interface';
import { ParsePositiveIntPipe } from '@/common/pipes/parse-positive-int.pipe';
import { PrismaService } from '@/prisma/prisma.service';
import type { SessionPayload } from '@/sessions/interfaces/session-payload.interface';
import type { SessionRequest } from '@/sessions/interfaces/session-request.interface';

/**
 * Enforces `@ClassroomAccess` on a route under `classrooms/:id`. The session's Role picks
 * the check: a Teacher must be a ClassroomTeacher of the Classroom, a Student must have an
 * Enrollment in it; anyone else gets the same 404 CLASSROOM_NOT_FOUND as for a Classroom
 * that does not exist. With `ownerOnly`, another ClassroomTeacher gets 403 FORBIDDEN. When
 * the path has `:sectionNumber`, the Section must exist (404 SECTION_NOT_FOUND), and a
 * Student must be enrolled in it (403 FORBIDDEN).
 *
 * Runs after the global guards, so the Role is already allowed, and before pipes, so it
 * parses the path itself with ParsePositiveIntPipe's 400. Takes no row lock: a request
 * overlapping the caller's removal may still go through.
 */
@Injectable()
export class ClassroomAccessGuard implements CanActivate {
  private readonly parsePositiveIntPipe = new ParsePositiveIntPipe();

  constructor(
    private readonly reflector: Reflector,
    private readonly prismaService: PrismaService,
  ) {}

  /** Throws 400, 403 or 404 as described on the class; otherwise lets the request through. */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { ownerOnly = false } = this.reflector.get<ClassroomAccessOptions>(
      CLASSROOM_ACCESS_KEY,
      context.getHandler(),
    );
    // `session` is set: RolesGuard runs first and refuses a request without one (every route here has `@Roles`).
    const { params, session } = context.switchToHttp().getRequest<
      SessionRequest & {
        session: SessionPayload;
        params: { id: string; sectionNumber?: string };
      }
    >();
    const classroomId = this.parsePositiveIntPipe.transform(params.id);
    const sectionNumber =
      params.sectionNumber === undefined
        ? null
        : this.parsePositiveIntPipe.transform(params.sectionNumber);
    if (session.role === Role.TEACHER) {
      await this.checkClassroomTeacher(session.id, classroomId, ownerOnly);
      if (sectionNumber !== null) {
        await this.findSectionId(classroomId, sectionNumber);
      }
      return true;
    }
    const ownSectionId = await this.findOwnSectionId(session.id, classroomId);
    if (sectionNumber === null) return true;
    const sectionId = await this.findSectionId(classroomId, sectionNumber);
    if (sectionId !== ownSectionId) {
      throw new ForbiddenException({
        code: API_ERROR_CODE.FORBIDDEN,
        message: 'Students may only open their own Section',
      });
    }
    return true;
  }

  /** 404 CLASSROOM_NOT_FOUND unless `userId` is a ClassroomTeacher; with `ownerOnly`, 403 FORBIDDEN unless the owner. */
  private async checkClassroomTeacher(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    ownerOnly: boolean,
  ): Promise<void> {
    const classroomTeacher = await this.prismaService.ClassroomTeacher.where({
      classroomId,
      userId,
    })
      .select('id')
      .include('classroom', (classroom) => classroom.select('ownerId'))
      .first();
    if (!classroomTeacher) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    // `classroom` is never null (`classroomId` is a required foreign key); the ORM types every N:1 include as nullable.
    if (ownerOnly && classroomTeacher.classroom!.ownerId !== userId) {
      throw new ForbiddenException({
        code: API_ERROR_CODE.FORBIDDEN,
        message: 'Only the Classroom owner may do this',
      });
    }
  }

  /** The id of the Section `userId` is enrolled in; 404 CLASSROOM_NOT_FOUND when they have no Enrollment here. */
  private async findOwnSectionId(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<ModelRow<'Section'>['id']> {
    const enrollment = await this.prismaService.Enrollment.where({
      classroomId,
      userId,
    })
      .select('sectionId')
      .first();
    if (!enrollment) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    return enrollment.sectionId;
  }

  /** The id of the Classroom's Section with that number; 404 SECTION_NOT_FOUND when it has none. */
  private async findSectionId(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<ModelRow<'Section'>['id']> {
    const section = await this.prismaService.Section.where({
      classroomId,
      number: sectionNumber,
    })
      .select('id')
      .first();
    if (!section) {
      throw new NotFoundException({
        code: API_ERROR_CODE.SECTION_NOT_FOUND,
        message: 'Section not found',
      });
    }
    return section.id;
  }
}
