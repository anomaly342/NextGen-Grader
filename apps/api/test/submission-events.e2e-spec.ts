import { SUBMISSION_EVENT } from '@repo/lib/submission/submission-events';
import { TestcaseVisibility } from '@repo/prisma';
import type { AddressInfo } from 'node:net';
import { once } from 'node:events';
import { Redis } from 'ioredis';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { PrismaService } from '@/prisma/prisma.service';
import { SocketsGateway } from '@/sockets/sockets.gateway';
import { createE2eApp } from './support/e2e-app.util';
import { E2E_REDIS_URL } from './support/e2e-env.constants';
import { FakeCmsWorker } from './support/fake-cms-worker.class';
import { getSubmission } from './support/get-submission.util';
import { getUserId } from './support/get-user-id.util';
import type { E2eApp } from './support/interfaces';
import { setUpProblem } from './support/set-up-problem.util';
import { signInStudent } from './support/sign-in-student.util';
import { signInWithGoogle } from './support/sign-in-with-google.util';
import { uploadSource } from './support/upload-source.util';
import { waitForJudged } from './support/wait-for-judged.util';

/** An event's name and its payload. */
type ReceivedEvent = [string, { status?: string; position?: number }];

describe('Submission events (e2e)', () => {
  const fakeCmsWorker = new FakeCmsWorker();
  const sockets: Socket[] = [];
  let e2e: E2eApp;
  /** A second API instance on the same Postgres and Redis. */
  let otherInstance: E2eApp;
  /** An API of another deployment: the same Redis server, another database number. */
  let otherDeployment: E2eApp;

  /** Opens a socket the way the web app does, through the web host, with the device's cookies. */
  const openSocket = (
    device?: TestAgent,
    { webHost }: Pick<E2eApp, 'webHost'> = e2e,
  ): Socket => {
    const { port } = webHost.address() as AddressInfo;
    const cookie = device?.jar
      .getCookies({
        domain: '127.0.0.1',
        path: '/api/socket.io',
        secure: false,
        script: false,
      })
      .toValueString();
    const socket = io(`http://127.0.0.1:${port}`, {
      path: '/api/socket.io',
      addTrailingSlash: false,
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      extraHeaders: cookie ? { cookie } : {},
    });
    sockets.push(socket);
    return socket;
  };

  /** Resolves once `socket` is let in; rejects when it is refused. */
  const waitForConnect = (socket: Socket): Promise<void> =>
    new Promise((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });

  /** Resolves with every event `socket` receives up to the `DONE` status. */
  const collectEvents = (socket: Socket): Promise<ReceivedEvent[]> =>
    new Promise((resolve) => {
      const events: ReceivedEvent[] = [];
      socket.onAny((...event: ReceivedEvent) => {
        events.push(event);
        if (event[1].status === 'DONE') resolve(events);
      });
    });

  beforeAll(async () => {
    process.env['JUDGE_VMS'] = await fakeCmsWorker.listen();
    e2e = await createE2eApp();
    otherInstance = await createE2eApp();
    const otherRedisUrl = new URL(E2E_REDIS_URL);
    otherRedisUrl.pathname = '/9';
    process.env['REDIS_URL'] = otherRedisUrl.toString();
    otherDeployment = await createE2eApp();
    for (const { webHost } of [e2e, otherInstance]) {
      webHost.listen(0);
      await once(webHost, 'listening');
    }
  });

  beforeEach(async () => {
    await e2e.resetState();
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });

  afterAll(async () => {
    for (const instance of [e2e, otherInstance, otherDeployment]) {
      instance.webHost.close();
      await instance.close();
    }
    fakeCmsWorker.close();
  });

  it('refuses a connection without a User session', async () => {
    // Given a browser that is not signed in
    const inputSocket = openSocket();
    // When it connects
    const actualError = await new Promise<Error | null>((resolve) => {
      inputSocket.once('connect', () => resolve(null));
      inputSocket.once('connect_error', resolve);
    });
    // Then it is refused like any other request
    expect(actualError?.message).toBe('NOT_SIGNED_IN');
  });

  it('sends me each status and each Result of my Submission as it is judged', async () => {
    // Given my open connection
    const { student, problemId } = await setUpProblem(e2e);
    const inputSocket = openSocket(student);
    await waitForConnect(inputSocket);
    const expectedDone = collectEvents(inputSocket);
    // When I upload a solution
    const inputId = await uploadSource(student, problemId);
    const actualEvents = await expectedDone;
    // Then the statuses come in order, with every Result before the last one
    expect(actualEvents.map(([name, { status }]) => status ?? name)).toEqual([
      'COMPILING',
      'JUDGING',
      'submission:result',
      'submission:result',
      'submission:result',
      'DONE',
    ]);
    expect(actualEvents[0]).toEqual([
      'submission:status',
      { submissionId: inputId, status: 'COMPILING' },
    ]);
    // And only the Sample's Result says what my program printed
    const actualResults = actualEvents
      .filter(([name]) => name === SUBMISSION_EVENT.RESULT)
      .map(([, payload]) => payload)
      .sort((a, b) => a.position! - b.position!);
    const expectedResult = { verdict: 'ACCEPTED', timeMs: 12, memoryKb: 3277 };
    expect(actualResults).toEqual([
      {
        submissionId: inputId,
        position: 1,
        result: {
          ...expectedResult,
          earnedPoints: 25,
          output: { text: '3\n', isCut: false },
        },
      },
      {
        submissionId: inputId,
        position: 2,
        result: { ...expectedResult, earnedPoints: 25, output: null },
      },
      {
        submissionId: inputId,
        position: 3,
        result: { ...expectedResult, earnedPoints: 50, output: null },
      },
    ]);
  });

  it('shows what my program printed on a Hidden test case once it is made a Sample', async () => {
    // Given a Submission judged while its second test case was Hidden
    const { student, problemId } = await setUpProblem(e2e);
    const inputId = await uploadSource(student, problemId);
    await waitForJudged(student, inputId);
    // When that test case is made a Sample
    await e2e.app
      .get(PrismaService)
      .Testcase.where({ problemId, position: 2 })
      .update({ visibility: TestcaseVisibility.SAMPLE });
    // Then I see its input, its output and mine
    const { testcases: actualTestcases } = await getSubmission(
      student,
      inputId,
    );
    expect(actualTestcases[1]).toMatchObject({
      input: { text: '1 2\n', isCut: false },
      output: { text: '3\n', isCut: false },
      result: { output: { text: '3\n', isCut: false } },
    });
  });

  it('sends nothing about my Submission to another User', async () => {
    // Given my open connection and another Student's
    const { student, problemId } = await setUpProblem(e2e);
    const inputOther = await signInStudent(
      e2e,
      's6601087654321@email.kmutnb.ac.th',
    );
    const [mySocket, otherSocket] = [student, inputOther].map((device) =>
      openSocket(device),
    );
    await Promise.all([waitForConnect(mySocket), waitForConnect(otherSocket)]);
    const actualEventNames: string[] = [];
    otherSocket.onAny((name: string) => actualEventNames.push(name));
    // When my Submission is judged to the end
    const expectedDone = collectEvents(mySocket);
    await uploadSource(student, problemId);
    await expectedDone;
    // Then the first event the other Student ever gets is one sent to them after it
    const expectedOwn = new Promise((resolve) =>
      otherSocket.once('own', resolve),
    );
    const inputOtherId = await getUserId(inputOther);
    e2e.app.get(SocketsGateway).emitToUser(inputOtherId, 'own', {});
    await expectedOwn;
    expect(actualEventNames).toEqual(['own']);
  });

  it('reaches me when I am connected to another API instance', async () => {
    // Given my connection to the second instance
    const inputStudent = await signInStudent(
      e2e,
      's6601012345678@email.kmutnb.ac.th',
    );
    const inputSocket = openSocket(inputStudent, otherInstance);
    await waitForConnect(inputSocket);
    // When the first instance sends me an event
    const actualEvent = new Promise((resolve) =>
      inputSocket.once('own', resolve),
    );
    const inputStudentId = await getUserId(inputStudent);
    e2e.app
      .get(SocketsGateway)
      .emitToUser(inputStudentId, 'own', { position: 1 });
    // Then I get it
    expect(await actualEvent).toEqual({ position: 1 });
  });

  it('hears nothing from a deployment on another database number of the same Redis', async () => {
    // Given my connection here
    const inputStudent = await signInStudent(
      e2e,
      's6601012345678@email.kmutnb.ac.th',
    );
    const inputSocket = openSocket(inputStudent);
    await waitForConnect(inputSocket);
    const actualEventNames: string[] = [];
    inputSocket.onAny((name: string) => actualEventNames.push(name));
    // When the other deployment sends an event to its own User with my id, before this one sends me one
    const inputUserId = await getUserId(inputStudent);
    otherDeployment.app
      .get(SocketsGateway)
      .emitToUser(inputUserId, 'theirs', {});
    await otherDeployment.app.get(Redis).ping();
    const expectedOwn = new Promise((resolve) =>
      inputSocket.once('own', resolve),
    );
    otherInstance.app.get(SocketsGateway).emitToUser(inputUserId, 'own', {});
    await expectedOwn;
    // Then I get only the one from here
    expect(actualEventNames).toEqual(['own']);
  });

  it('closes my connection when I sign in on another device', async () => {
    // Given my connection to the second instance
    const inputEmail = 's6601012345678@email.kmutnb.ac.th';
    const inputStudent = await signInStudent(e2e, inputEmail);
    const inputSocket = openSocket(inputStudent, otherInstance);
    await waitForConnect(inputSocket);
    const actualReason = new Promise((resolve) =>
      inputSocket.once('disconnect', resolve),
    );
    // When I sign in on another device, through the first instance
    await signInWithGoogle(e2e, request.agent(e2e.webHost), inputEmail);
    // Then the server closes the first device's connection
    expect(await actualReason).toBe('io server disconnect');
  });

  it('closes my connection when I sign out', async () => {
    // Given my open connection
    const inputStudent = await signInStudent(
      e2e,
      's6601012345678@email.kmutnb.ac.th',
    );
    const inputSocket = openSocket(inputStudent);
    await waitForConnect(inputSocket);
    const actualReason = new Promise((resolve) =>
      inputSocket.once('disconnect', resolve),
    );
    // When I sign out
    await inputStudent.post('/api/auth/logout').expect(204);
    // Then the server closes it
    expect(await actualReason).toBe('io server disconnect');
  });
});
