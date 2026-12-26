// Runs every e2e spec, split into groups that run at the same time. Each group has its own Postgres database (created
// and migrated by the suite's global setup, dropped here at the end) and its own Redis database number.
// Needs the containers from start-e2e-services.mjs. Prints a group's output only when it fails.
import { spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';

const API_DIR = fileURLToPath(new URL('..', import.meta.url));
const TEST_DIR = join(API_DIR, 'test');
/** docker-compose.yml's Postgres and Redis. */
const POSTGRES_URL = 'postgresql://postgres:postgres@localhost:5434';
const REDIS_URL = 'redis://:redis@localhost:6379';
/** One per group. 15 is `test:e2e`'s own, and submission-events.e2e-spec.ts also uses 9. */
const REDIS_DATABASES = [10, 11, 12];

/** Splits the specs so that the groups' file sizes, which follow their run times, are about equal. */
function splitSpecs() {
  const groups = REDIS_DATABASES.map((redisDatabase) => ({
    redisDatabase,
    databaseName: `ngg_parallel_${redisDatabase}_e2e`,
    specs: [],
    size: 0,
  }));
  const specs = readdirSync(TEST_DIR)
    .filter((name) => name.endsWith('.e2e-spec.ts'))
    .map((name) => ({ name, size: statSync(join(TEST_DIR, name)).size }))
    .sort((a, b) => b.size - a.size);
  for (const { name, size } of specs) {
    const smallest = groups.reduce((a, b) => (b.size < a.size ? b : a));
    smallest.specs.push(name);
    smallest.size += size;
  }
  return groups;
}

/** Runs one group's specs; resolves with whether they passed and what Jest printed. */
function runGroup({ redisDatabase, databaseName, specs }) {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [
        '--experimental-vm-modules',
        'node_modules/jest/bin/jest.js',
        '--config',
        './test/jest-e2e.json',
        '--runTestsByPath',
        ...specs.map((name) => join('test', name)),
      ],
      {
        cwd: API_DIR,
        env: {
          ...process.env,
          E2E_DATABASE_URL: `${POSTGRES_URL}/${databaseName}`,
          E2E_REDIS_URL: `${REDIS_URL}/${redisDatabase}`,
        },
      },
    );
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => (output += chunk));
    child.on('close', (code) => {
      const hasPassed = code === 0;
      console.log(`${hasPassed ? 'PASS' : 'FAIL'} ${specs.join(', ')}`);
      console.log(
        hasPassed ? output.match(/^(Tests|Time): .*$/gm)?.join('\n') : output,
      );
      resolve(hasPassed);
    });
  });
}

async function dropDatabases(databaseNames) {
  const client = new Client({ connectionString: `${POSTGRES_URL}/postgres` });
  await client.connect();
  try {
    for (const name of databaseNames) {
      await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    }
  } finally {
    await client.end();
  }
}

const groups = splitSpecs();
try {
  const results = await Promise.all(groups.map(runGroup));
  if (results.includes(false)) process.exitCode = 1;
} finally {
  await dropDatabases(groups.map(({ databaseName }) => databaseName));
}
