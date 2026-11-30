// Stops `dev` on a Node older than the root package.json's `engines.node`.
// Workspace packages ship raw TypeScript, which an older Node cannot load.
import { readFileSync } from 'node:fs';

const { engines } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
);
const requiredMajor = Number(engines.node.replace('>=', ''));
const currentMajor = Number(process.versions.node.split('.')[0]);

if (currentMajor < requiredMajor) {
  console.error(
    `Node ${requiredMajor} or newer is required, but this is Node ${process.versions.node}. Install it, then run dev again.`,
  );
  process.exit(1);
}
