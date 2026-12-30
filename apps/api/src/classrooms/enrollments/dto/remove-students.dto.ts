import { PickType } from '@nestjs/swagger';
import { MoveStudentsDto } from './move-students.dto';

/** Body of POST /classrooms/:id/students/remove. Same `userIds` rules as moving Students. */
export class RemoveStudentsDto extends PickType(MoveStudentsDto, [
  'userIds',
] as const) {}
