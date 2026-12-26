// PostToolUse hook (Edit, Write): formats the file just written with the repo's Prettier,
// so `bun run verify` and the pre-commit check never fail on formatting.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

const projectDir = resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
const prettierBin = resolve(
  projectDir,
  'node_modules/prettier/bin/prettier.cjs',
);

/** The edited file's absolute path, or null when the hook input has none. */
function readEditedPath() {
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    const filePath = input?.tool_input?.file_path;
    return typeof filePath === 'string' && filePath !== ''
      ? resolve(filePath)
      : null;
  } catch {
    return null;
  }
}

const filePath = readEditedPath();
const relativePath = filePath === null ? '' : relative(projectDir, filePath);
const isInsideProject =
  relativePath !== '' &&
  !relativePath.startsWith('..') &&
  !isAbsolute(relativePath);

if (isInsideProject) {
  // Unknown or ignored files pass silently; a file Prettier cannot parse is left as written.
  spawnSync(
    process.execPath,
    [
      prettierBin,
      '--write',
      '--ignore-unknown',
      '--log-level=silent',
      filePath,
    ],
    { cwd: projectDir, stdio: 'ignore' },
  );
}
