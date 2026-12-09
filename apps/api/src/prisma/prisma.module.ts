import { Global, Module, OnModuleDestroy } from '@nestjs/common';
import { db } from '@repo/prisma';
import { FsObjectsService } from './fs-objects.service';
import { PrismaService } from './prisma.service';

/**
 * Global so any module can inject PrismaService and FsObjectsService (file
 * bytes in CMS's `fsobjects` table) without importing this module.
 * Owns the client's lifecycle, so PrismaService doesn't have to expose it.
 */
@Global()
@Module({
  providers: [PrismaService, FsObjectsService],
  exports: [PrismaService, FsObjectsService],
})
export class PrismaModule implements OnModuleDestroy {
  /** Closes the shared connection pool when Nest shuts down. */
  async onModuleDestroy(): Promise<void> {
    await db.close();
  }
}
