import { execSync } from 'node:child_process';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { E2E_DATABASE_URL } from './e2e-env.constants';

/** packages/prisma, where the migrations and prisma.config.ts live. */
const PRISMA_PACKAGE_DIR = resolve(__dirname, '../../../../packages/prisma');

/**
 * Drops and creates the e2e database, so each run migrates from scratch. A
 * database left by a migration that was re-planned (deleted and planned
 * again) would otherwise make every later run fail.
 */
async function recreateDatabase(): Promise<void> {
  const url = new URL(E2E_DATABASE_URL);
  const databaseName = url.pathname.slice(1);
  // E2E_DATABASE_URL can be overridden: never drop a database that is not an e2e one.
  if (!databaseName.endsWith('_e2e')) {
    throw new Error(
      `E2E_DATABASE_URL must name a database ending in _e2e, got "${databaseName}"`,
    );
  }
  url.pathname = '/postgres';
  const client = new Client({ connectionString: url.toString() });
  await client.connect();
  try {
    await client.query(
      `DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`,
    );
    await client.query(`CREATE DATABASE "${databaseName}"`);
  } finally {
    await client.end();
  }
}

/** Applies every migration to the new e2e database. */
function migrateDatabase(): void {
  execSync(`bunx prisma db migrate --db "${E2E_DATABASE_URL}" --yes`, {
    cwd: PRISMA_PACKAGE_DIR,
    stdio: 'inherit',
  });
}

/** Jest `globalSetup`: runs once before the e2e suite. */
export default async function setupE2e(): Promise<void> {
  await recreateDatabase();
  migrateDatabase();
}
