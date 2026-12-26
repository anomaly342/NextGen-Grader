import { Module } from '@nestjs/common';
import { S3Service } from './s3.service';

/** The S3-compatible file store holding Teacher uploads (ADR 0009). */
@Module({
  providers: [S3Service],
  exports: [S3Service],
})
export class S3Module {}
