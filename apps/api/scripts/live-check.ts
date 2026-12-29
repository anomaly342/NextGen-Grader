// Starts the web app and the API with a slow fake Worker, to watch live judging in a browser:
// docs/agents/browser-checks.md, "Checking live judging". Runs beside `bun dev`: it has its own ports, builds, Postgres
// database and Redis database number. Ctrl+C stops everything and deletes the data. A run that was killed instead
// leaves its data: the next run replaces it, and `--clean` deletes it without starting anything.
//
// Usage, in apps/api: bun run live-check [--clean]
import { spawn, type ChildProcess } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { createConnection } from 'node:net';
import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { Redis } from 'ioredis';
import { Client } from 'pg';
import { FakeCmsWorker } from '../test/support/fake-cms-worker.class';

const API_DIR = resolve(__dirname, '..');
const WEB_DIR = resolve(API_DIR, '../web');
const PRISMA_DIR = resolve(API_DIR, '../../packages/prisma');

const API_PORT = 4100;
const WEB_PORT = 3123;
/** Not `localhost`, whose session cookie belongs to the developer's own sign-in. */
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`;
const WORKER_REPLY_DELAY_MS = 3000;
const START_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 300;

/** docker-compose.yml's Postgres and Redis. */
const POSTGRES_URL = 'postgresql://postgres:postgres@localhost:5434';
const DATABASE_NAME = 'ngg_live_check_e2e';
const DATABASE_URL = `${POSTGRES_URL}/${DATABASE_NAME}`;
const REDIS_URL = 'redis://:redis@localhost:6379/14';
/** The e2e suite's bucket: files are named by their hash, so sharing it is safe. */
const S3_BUCKET = 'nextgen-grader-e2e';

const WEB_ENV = {
  NODE_ENV: 'production',
  NEXT_DIST_DIR: '.next/live-check',
  API_INTERNAL_URL: `http://localhost:${API_PORT}`,
} as const;
/** `next build` points this at its own build folder; `next dev` and the type check need it as it was. */
const NEXT_ENV_FILE = resolve(WEB_DIR, 'next-env.d.ts');

const servers: ChildProcess[] = [];
const worker = new FakeCmsWorker(WORKER_REPLY_DELAY_MS);
let isStopping = false;

/** Runs a command to its end; throws with its output when it fails. */
function run(
  command: string,
  args: readonly string[],
  cwd: string,
  env: Readonly<Record<string, string>> = {},
): Promise<void> {
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolveRun();
      else reject(new Error(`${command} ${args.join(' ')} failed:\n${output}`));
    });
  });
}

/** Starts a server; everything stops when it exits by itself. */
function startServer(
  args: readonly string[],
  cwd: string,
  env: Readonly<Record<string, string>>,
): void {
  const child = spawn('node', args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    if (!isStopping) void stop(`A server exited with code ${code}.`);
  });
  servers.push(child);
}

function isPortOpen(port: number): Promise<boolean> {
  return new Promise((resolvePort) => {
    const socket = createConnection({ port, host: '127.0.0.1' });
    socket.on('connect', () => {
      socket.destroy();
      resolvePort(true);
    });
    socket.on('error', () => resolvePort(false));
  });
}

async function waitForPort(port: number): Promise<void> {
  const giveUpAt = Date.now() + START_TIMEOUT_MS;
  while (!(await isPortOpen(port))) {
    if (Date.now() > giveUpAt) throw new Error(`Nothing answers on ${port}.`);
    await setTimeout(POLL_INTERVAL_MS);
  }
}

/** Deletes what an earlier run left or this one made; `isNew` then creates an empty database. */
async function resetData({ isNew }: { isNew: boolean }): Promise<void> {
  const redis = new Redis(REDIS_URL);
  await redis.flushdb();
  redis.disconnect();
  const client = new Client({ connectionString: `${POSTGRES_URL}/postgres` });
  await client.connect();
  try {
    await client.query(
      `DROP DATABASE IF EXISTS "${DATABASE_NAME}" WITH (FORCE)`,
    );
    if (isNew) await client.query(`CREATE DATABASE "${DATABASE_NAME}"`);
  } finally {
    await client.end();
  }
}

async function prepareDatabase(): Promise<void> {
  await resetData({ isNew: true });
  await run(
    process.execPath,
    ['x', 'prisma', 'db', 'migrate', '--db', DATABASE_URL, '--yes'],
    PRISMA_DIR,
  );
  await run(process.execPath, ['src/seeds/problems.ts'], PRISMA_DIR, {
    DATABASE_URL,
    S3_BUCKET,
  });
}

async function buildWeb(): Promise<void> {
  const nextEnv = await readFile(NEXT_ENV_FILE, 'utf8').catch(() => null);
  try {
    await run(
      'node',
      ['node_modules/next/dist/bin/next', 'build'],
      WEB_DIR,
      WEB_ENV,
    );
  } finally {
    if (nextEnv !== null) await writeFile(NEXT_ENV_FILE, nextEnv);
  }
}

async function stop(error?: unknown): Promise<void> {
  if (isStopping) return;
  isStopping = true;
  if (error) console.error(error);
  for (const server of servers) server.kill();
  worker.close();
  await resetData({ isNew: false });
  process.exit(error ? 1 : 0);
}

async function start(): Promise<void> {
  for (const port of [API_PORT, WEB_PORT]) {
    if (await isPortOpen(port)) {
      console.error(`Port ${port} is in use. Is another live-check running?`);
      // Not a throw: `stop` would delete the data the other run is using.
      process.exit(1);
    }
  }
  if (process.argv.includes('--clean')) {
    await stop();
    return;
  }
  console.log('Building the API and the web app, and seeding a database…');
  await Promise.all([
    prepareDatabase(),
    run(
      'node',
      [
        'node_modules/@nestjs/cli/bin/nest.js',
        'build',
        '--path',
        'tsconfig.live-check.json',
      ],
      API_DIR,
    ),
    buildWeb(),
  ]);

  const judgeVms = await worker.listen();
  startServer(
    ['--env-file=.env.development', 'node_modules/.cache/live-check/main.js'],
    API_DIR,
    {
      PORT: String(API_PORT),
      WEB_URL,
      DATABASE_URL,
      REDIS_URL,
      S3_BUCKET,
      JUDGE_VMS: judgeVms,
    },
  );
  startServer(
    ['node_modules/next/dist/bin/next', 'start', '-p', String(WEB_PORT)],
    WEB_DIR,
    WEB_ENV,
  );
  await Promise.all([waitForPort(API_PORT), waitForPort(WEB_PORT)]);
  console.log(
    `\nReady: ${WEB_URL}/login, as test01 / password123. Every Worker reply takes ${WORKER_REPLY_DELAY_MS / 1000} s. ` +
      'Ctrl+C stops everything.',
  );
}

process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
start().catch(stop);
