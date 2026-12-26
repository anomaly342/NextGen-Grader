import { Module } from '@nestjs/common';
import { SessionsModule } from '@/sessions/sessions.module';
import { SocketsGateway } from './sockets.gateway';

/** Live events to signed-in Users. Other modules send one through `SocketsGateway.emitToUser`. */
@Module({
  imports: [SessionsModule],
  providers: [SocketsGateway],
  exports: [SocketsGateway],
})
export class SocketsModule {}
