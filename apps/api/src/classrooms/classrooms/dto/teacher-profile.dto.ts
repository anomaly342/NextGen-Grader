import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One teacher as a Student sees them: Display name and photo only, no email or User id. */
export class TeacherProfileDto implements Pick<
  ModelRow<'User'>,
  'name' | 'avatarUrl'
> {
  @ApiProperty({ example: 'Somsak T.' })
  readonly name!: string;

  @ApiProperty({ example: 'https://lh3.googleusercontent.com/…' })
  readonly avatarUrl!: string;
}
