import type { CutText } from '@repo/lib/submission/submission';
import { ApiProperty } from '@nestjs/swagger';

/** A Sample test case's file as text, cut short past a few KB. */
export class CutTextDto implements CutText {
  @ApiProperty({ example: '3 4\n' })
  readonly text!: string;

  @ApiProperty({ description: 'Whether the file goes on after `text`.' })
  readonly isCut!: boolean;
}
