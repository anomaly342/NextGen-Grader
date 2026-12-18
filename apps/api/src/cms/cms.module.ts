import { Module } from '@nestjs/common';
import { CmsJobsService } from './cms-jobs.service';
import { CmsRpcService } from './cms-rpc.service';

/**
 * Talks to CMS v1.5.1 Workers (ADR 0007): `CmsRpcService` carries calls over
 * CMS's RPC, one `CmsRpcConnection` per Worker; `CmsJobsService` builds the
 * jobs and reads their replies.
 */
@Module({
  providers: [CmsRpcService, CmsJobsService],
  exports: [CmsRpcService, CmsJobsService],
})
export class CmsModule {}
