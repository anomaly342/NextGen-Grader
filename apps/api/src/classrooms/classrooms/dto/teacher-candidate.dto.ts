import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** A Teacher the Classroom owner can add as a ClassroomTeacher. */
export class TeacherCandidateDto implements Pick<
  ModelRow<'User'>,
  'id' | 'name' | 'email' | 'avatarUrl'
> {
  @ApiProperty({
    type: 'integer',
    example: 3,
    description: 'The `userId` to add.',
  })
  readonly id!: number;

  @ApiProperty({ example: 'Somsak T.' })
  readonly name!: string;

  @ApiProperty({ example: 'somsak.t@kmutnb.ac.th' })
  readonly email!: string;

  @ApiProperty({ example: 'https://lh3.googleusercontent.com/…' })
  readonly avatarUrl!: string;
}
