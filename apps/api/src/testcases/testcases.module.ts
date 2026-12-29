import { Module } from '@nestjs/common';
import { TestcasesService } from './testcases.service';

/** What a Student may see of test cases and of their Results on them. */
@Module({
  providers: [TestcasesService],
  exports: [TestcasesService],
})
export class TestcasesModule {}
