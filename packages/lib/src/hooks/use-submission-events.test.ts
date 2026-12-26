import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from 'bun:test';
import { GlobalRegistrator } from '@happy-dom/global-registrator';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createElement, type ReactNode } from 'react';
import { Server } from 'socket.io';
import type { Submission } from '../submission/submission.ts';
import {
  getSubmissionQueryKey,
  useSubmissionEvents,
} from './use-submission-events.ts';

const SUBMISSION: Submission = {
  id: 7,
  status: 'QUEUED',
  createdAt: '2026-12-22T07:05:00.000Z',
  score: null,
  rawScore: null,
  isLate: false,
  compilerMessage: null,
  hasHealthyWorker: false,
  problem: {
    id: 1,
    title: 'A + B',
    maxScore: 100,
    timeLimitMs: 1000,
    memoryLimitMb: 256,
    allowLateSubmissions: false,
    latePenaltyPct: 0,
  },
  classroom: { id: 1, name: 'Lab', language: 'CPP17', sectionNumber: 1 },
  testcases: [
    {
      position: 1,
      visibility: 'HIDDEN',
      points: 100,
      timeLimitMs: null,
      memoryLimitMb: null,
      input: null,
      expectedOutput: null,
      result: null,
    },
  ],
};

const RESULT = {
  verdict: 'ACCEPTED',
  earnedPoints: 100,
  timeMs: 12,
  memoryKb: 3277,
  output: null,
} as const;

/** Long enough for an event that must change nothing to have arrived. */
const QUIET_MS = 150;

/** The API's side: a real Socket.IO server where the web host serves it. */
const httpServer = createServer();
const server = new Server(httpServer, {
  path: '/api/socket.io',
  addTrailingSlash: false,
  transports: ['websocket'],
});
let isSignedIn = true;
/** How often the page asked the API for the Submission. */
let fetchCount = 0;

server.use((_socket, next) => {
  next(isSignedIn ? undefined : new Error('NOT_SIGNED_IN'));
});

/** Renders the hook beside the query it keeps up to date, and waits until both are settled. */
async function renderConnected() {
  const queryClient = new QueryClient();
  const queryKey = getSubmissionQueryKey(SUBMISSION.id);
  const { result, unmount } = renderHook(
    () => {
      const { data } = useQuery({
        queryKey,
        queryFn: () => {
          fetchCount += 1;
          return SUBMISSION;
        },
        initialData: SUBMISSION,
        staleTime: Infinity,
      });
      useSubmissionEvents(SUBMISSION.id);
      return data;
    },
    {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client: queryClient }, children),
    },
  );
  await waitFor(() => expect(fetchCount).toBe(1));
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  return { result, unmount };
}

beforeAll(async () => {
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const { port } = httpServer.address() as AddressInfo;
  GlobalRegistrator.register({ url: `http://127.0.0.1:${port}` });
});

beforeEach(() => {
  isSignedIn = true;
  fetchCount = 0;
});

afterEach(cleanup);

afterAll(async () => {
  // Not awaited: under Bun it closes the port but never resolves.
  void server.close();
  await GlobalRegistrator.unregister();
});

describe('useSubmissionEvents', () => {
  test('shows a Result as it arrives, without asking the API', async () => {
    const { result } = await renderConnected();
    server.emit('submission:result', {
      submissionId: 7,
      position: 1,
      result: RESULT,
    });
    await waitFor(() =>
      expect(result.current.testcases[0].result).toEqual(RESULT),
    );
    expect(result.current.hasHealthyWorker).toBe(true);
    expect(fetchCount).toBe(1);
  });

  test('shows that judging started, without asking the API', async () => {
    const { result } = await renderConnected();
    server.emit('submission:status', { submissionId: 7, status: 'JUDGING' });
    await waitFor(() => expect(result.current.status).toBe('JUDGING'));
    expect(result.current.hasHealthyWorker).toBe(true);
    expect(fetchCount).toBe(1);
  });

  test('asks the API again at any other status', async () => {
    await renderConnected();
    server.emit('submission:status', { submissionId: 7, status: 'DONE' });
    await waitFor(() => expect(fetchCount).toBe(2));
  });

  test("ignores another Submission's events", async () => {
    const { result } = await renderConnected();
    server.emit('submission:status', { submissionId: 8, status: 'DONE' });
    server.emit('submission:result', {
      submissionId: 8,
      position: 1,
      result: RESULT,
    });
    await Bun.sleep(QUIET_MS);
    expect(result.current).toEqual(SUBMISSION);
    expect(fetchCount).toBe(1);
  });
});

describe('useSocket', () => {
  test('refetches after a lost connection comes back', async () => {
    await renderConnected();
    // Only the transport: the way a network failure looks.
    for (const socket of server.sockets.sockets.values()) {
      socket.conn.close();
    }
    await waitFor(() => expect(fetchCount).toBe(2), { timeout: 4000 });
    expect(server.sockets.sockets.size).toBe(1);
  });

  test('connects again when the API closes it but the browser has a newer session', async () => {
    await renderConnected();
    server.disconnectSockets(true);
    await waitFor(() => expect(fetchCount).toBe(2));
    expect(server.sockets.sockets.size).toBe(1);
  });

  test('refetches once, for the 401, when the API refuses it', async () => {
    await renderConnected();
    isSignedIn = false;
    server.disconnectSockets(true);
    await waitFor(() => expect(fetchCount).toBe(2));
    await Bun.sleep(QUIET_MS);
    expect(fetchCount).toBe(2);
    expect(server.sockets.sockets.size).toBe(0);
  });

  test('closes the connection when the page is left', async () => {
    const { unmount } = await renderConnected();
    unmount();
    await waitFor(() => expect(server.sockets.sockets.size).toBe(0));
  });
});
