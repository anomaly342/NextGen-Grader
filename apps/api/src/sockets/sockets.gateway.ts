import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import type { ModelRow } from '@repo/prisma';
import { OnApplicationShutdown } from '@nestjs/common';
import {
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayInit,
} from '@nestjs/websockets';
import { createAdapter } from '@socket.io/redis-adapter';
import cookieParser from 'cookie-parser';
import type { Request } from 'express';
import { Redis } from 'ioredis';
import type { Server, Socket } from 'socket.io';
import { readCookie } from '@/common/utils/read-cookie.util';
import { SESSION_COOKIE_NAME } from '@/sessions/sessions.constants';
import { SessionsService } from '@/sessions/sessions.service';

/**
 * Pushes events to signed-in Users over Socket.IO, reached through the web
 * host's `/api` rewrite like every route. A connection needs a current User
 * session cookie and only ever listens. Redis carries each event to the API
 * instance that holds the User's connections.
 */
@WebSocketGateway({
  path: '/api/v1/socket.io',
  addTrailingSlash: false,
  serveClient: false,
  // No long polling: its requests would all have to reach the same instance.
  transports: ['websocket'],
})
export class SocketsGateway
  implements OnGatewayInit<Server>, OnApplicationShutdown
{
  @WebSocketServer()
  private readonly server!: Server;

  private readonly publisher: Redis;
  private readonly subscriber: Redis;

  constructor(
    private readonly sessionsService: SessionsService,
    redisService: Redis,
  ) {
    // The adapter handles no rejected command, which would end the process: wait out a Redis outage instead.
    this.publisher = redisService.duplicate({ maxRetriesPerRequest: null });
    this.subscriber = redisService.duplicate({ maxRetriesPerRequest: null });
  }

  /** Connects the instances through Redis and lets in only connections with a User session. */
  afterInit(server: Server): void {
    // Redis pub/sub ignores the database number: without it in the channel names, deployments that share a server would mix.
    const key = `socket.io-${this.publisher.options.db ?? 0}`;
    server.adapter(createAdapter(this.publisher, this.subscriber, { key }));
    server.engine.use(cookieParser());
    server.use((socket, next) => {
      this.joinOwnRoom(socket).then(() => next(), next);
    });
  }

  /** Sends `event` to every connection `userId` has open, on any API instance. */
  emitToUser(
    userId: ModelRow<'User'>['id'],
    event: string,
    payload: object,
  ): void {
    this.server.to(this.buildRoomName(userId)).emit(event, payload);
  }

  /**
   * Closes every connection `userId` has open, on any API instance. Call it
   * when their session ends: a connection's session is only checked as it opens.
   */
  disconnectUser(userId: ModelRow<'User'>['id']): void {
    this.server.in(this.buildRoomName(userId)).disconnectSockets(true);
  }

  /** Closes the Redis connections;the adapter still uses them until Nest has closed the server. */
  async onApplicationShutdown(): Promise<void> {
    await Promise.all([this.publisher.quit(), this.subscriber.quit()]);
  }

  /** Puts the connection in its User's room; rejects with `NOT_SIGNED_IN` without a User session. */
  private async joinOwnRoom(socket: Socket): Promise<void> {
    const cookieId = readCookie(socket.request as Request, SESSION_COOKIE_NAME);
    const session = cookieId
      ? await this.sessionsService.findCurrentUserSession(cookieId)
      : null;
    if (!session) throw new Error(AUTH_ERROR_CODE.NOT_SIGNED_IN);
    await socket.join(this.buildRoomName(session.id));
  }

  /** The room holding every connection of one User. */
  private buildRoomName(userId: ModelRow<'User'>['id']): string {
    return `user:${userId}`;
  }
}
