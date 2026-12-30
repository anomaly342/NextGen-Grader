import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One Student of a Classroom as a ClassroomTeacher sees them. */
export class ClassroomStudentDto
  implements
    Pick<ModelRow<'Enrollment'>, 'userId'>,
    Pick<ModelRow<'User'>, 'name' | 'email' | 'avatarUrl'>
{
  @ApiProperty({
    type: 'integer',
    example: 12,
    description: 'Addresses the Student when moving or removing them.',
  })
  readonly userId!: number;

  @ApiProperty({ example: 'Somchai J.' })
  readonly name!: string;

  @ApiProperty({ example: 's6601012345678@email.kmutnb.ac.th' })
  readonly email!: string;

  @ApiProperty({ example: 'https://lh3.googleusercontent.com/…' })
  readonly avatarUrl!: string;

  @ApiProperty({ type: 'integer', example: 1 })
  readonly sectionNumber!: number;
}
