import { useEffect } from 'react';
import { io, type Socket } from 'socket.io-client';
import { API_BASE_PATH } from '../api/browser-client.ts';

/**
 * Holds a connection for the signed-in User's own events while the component
 * is mounted, under the same relative `/api` as every request, so the session
 * cookie goes with it. It reconnects by itself.
 *
 * `subscribe` adds the event listeners. `refetch` loads what they keep up to
 * date: it runs on every (re)connection, because events sent before it are
 * lost, and when the API refuses the connection, because the same 401 on a
 * request leads to /login. Pass both from `useCallback`: a new one reconnects.
 */
export function useSocket(
  subscribe: (socket: Socket) => void,
  refetch: () => void,
): void {
  useEffect(() => {
    const socket = io({
      path: `${API_BASE_PATH}/socket.io`,
      // Next redirects a path that ends in a slash.
      addTrailingSlash: false,
      transports: ['websocket'],
      forceNew: true,
    });
    socket.on('connect', refetch);
    // The API closes the connection when the session ends, and only this reason stops Socket.IO reconnecting by itself.
    // Try again: the browser may hold a newer session, from a sign-in in another tab.
    socket.on('disconnect', (reason) => {
      if (reason === 'io server disconnect') socket.connect();
    });
    // Inactive means refused, not just unreachable.
    socket.on('connect_error', () => {
      if (!socket.active) refetch();
    });
    subscribe(socket);
    return () => {
      socket.disconnect();
    };
  }, [subscribe, refetch]);
}
