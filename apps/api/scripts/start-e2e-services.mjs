// Starts the Postgres, Redis and RustFS containers the e2e suite needs (docker-compose.yml),
// waiting until they are up. CI skips this and starts its own.
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const composeFile = fileURLToPath(
  new URL('../../../docker-compose.yml', import.meta.url),
);

try {
  execSync('docker info', { stdio: 'ignore' });
} catch {
  console.error(
    'Docker is not running. Start Docker Desktop, then run test:e2e again.',
  );
  process.exit(1);
}

execSync(
  `docker compose -f "${composeFile}" up -d --wait postgres redis rustfs`,
  {
    stdio: 'inherit',
  },
);
