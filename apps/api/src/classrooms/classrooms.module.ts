import { Module } from '@nestjs/common';
import { ClassroomsController } from './classrooms.controller';
import { ClassroomsService } from './classrooms.service';
import { SectionsController } from './sections.controller';
import { SectionsService } from './sections.service';

/** Classrooms, their ClassroomTeachers and their Sections. */
@Module({
  controllers: [ClassroomsController, SectionsController],
  providers: [ClassroomsService, SectionsService],
})
export class ClassroomsModule {}
