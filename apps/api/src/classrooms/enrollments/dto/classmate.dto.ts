import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One Student of a Section as another Student of it sees them: no email and no User id. */
export class ClassmateDto implements Pick<
  ModelRow<'User'>,
  'name' | 'avatarUrl'
> {
  @ApiProperty({ example: 'Somchai J.' })
  readonly name!: string;

  @ApiProperty({ example: 'https://lh3.googleusercontent.com/…' })
  readonly avatarUrl!: string;
}
