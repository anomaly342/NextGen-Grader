import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

/**
 * Connects BullMQ to the Redis in `REDIS_URL`, for every queue an app module
 * registers with `BullModule.registerQueue`. `@nestjs/bullmq` closes the queue
 * workers, then the queues, when Nest shuts down.
 */
@Module({
  imports: [
    BullModule.forRootAsync({
      useFactory: () => ({ connection: { url: process.env['REDIS_URL'] } }),
    }),
  ],
})
export class BullmqModule {}
