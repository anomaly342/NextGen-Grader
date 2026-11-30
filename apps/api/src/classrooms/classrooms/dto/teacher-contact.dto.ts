import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One ClassroomTeacher as a Student sees them: no User id. */
export class TeacherContactDto implements Pick<
  ModelRow<'User'>,
  'name' | 'email' | 'avatarUrl'
> {
  @ApiProperty({ example: 'Somsak T.' })
  readonly name!: string;

  @ApiProperty({ example: 'somsak.t@kmutnb.ac.th' })
  readonly email!: string;

  @ApiProperty({ example: 'https://lh3.googleusercontent.com/…' })
  readonly avatarUrl!: string;
}
