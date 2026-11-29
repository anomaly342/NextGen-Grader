import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One ClassroomTeacher as a ClassroomTeacher sees them, the Classroom owner marked. */
export class ClassroomTeacherDto
  implements
    Pick<ModelRow<'ClassroomTeacher'>, 'userId'>,
    Pick<ModelRow<'User'>, 'name' | 'email' | 'avatarUrl'>
{
  @ApiProperty({ type: 'integer', example: 3 })
  readonly userId!: number;

  @ApiProperty({ example: 'Somsak T.' })
  readonly name!: string;

  @ApiProperty({ example: 'somsak.t@kmutnb.ac.th' })
  readonly email!: string;

  @ApiProperty({ example: 'https://lh3.googleusercontent.com/…' })
  readonly avatarUrl!: string;

  @ApiProperty({ description: 'Whether this is the Classroom owner.' })
  readonly isOwner!: boolean;
}
