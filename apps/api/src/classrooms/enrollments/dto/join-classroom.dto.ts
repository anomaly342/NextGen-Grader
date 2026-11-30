import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

/** Body of POST /classrooms/join: the Join code as the Student typed it. */
export class JoinClassroomDto implements Pick<ModelRow<'Section'>, 'joinCode'> {
  @ApiProperty({
    example: 'K7MPQ',
    description: 'In any case; spaces around it are ignored.',
  })
  @IsString()
  readonly joinCode!: string;
}
