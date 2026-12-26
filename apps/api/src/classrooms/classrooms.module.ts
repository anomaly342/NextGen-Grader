import { Module } from '@nestjs/common';
import { ClassroomsController } from './classrooms/classrooms.controller';
import { ClassroomsService } from './classrooms/classrooms.service';
import { EnrollmentsController } from './enrollments/enrollments.controller';
import { EnrollmentsService } from './enrollments/enrollments.service';
import { SectionsController } from './sections/sections.controller';
import { SectionsService } from './sections/sections.service';

/** Classrooms, their ClassroomTeachers, their Sections and their Enrollments. */
@Module({
  controllers: [
    ClassroomsController,
    EnrollmentsController,
    SectionsController,
  ],
  providers: [ClassroomsService, EnrollmentsService, SectionsService],
})
export class ClassroomsModule {}
