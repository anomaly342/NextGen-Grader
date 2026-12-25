/**
 * Where the e2e suite talks to. Defaults match docker-compose.yml, but use a
 * separate database, Redis db index and RustFS bucket so tests never touch dev
 * data. Override with E2E_DATABASE_URL / E2E_REDIS_URL (e.g. in CI).
 */
export const E2E_DATABASE_URL =
  process.env['E2E_DATABASE_URL'] ??
  'postgresql://postgres:postgres@localhost:5434/nextgen_grader_e2e';

export const E2E_REDIS_URL =
  process.env['E2E_REDIS_URL'] ?? 'redis://:redis@localhost:6379/15';

/** docker-compose.yml's RustFS, in CI too. */
export const E2E_S3_ENDPOINT = 'http://localhost:9000';
export const E2E_S3_BUCKET = 'nextgen-grader-e2e';
export const E2E_S3_ACCESS_KEY_ID = 'nextgen-dev';
export const E2E_S3_SECRET_ACCESS_KEY = 'nextgen-dev-secret';

/** The web host: the allowed CORS origin and the host Google's callback goes through. */
export const E2E_WEB_URL = 'http://web.test';
