// Runs block-shell-habits.mjs on sample commands: node --test .claude/hooks/
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const HOOK = fileURLToPath(
  new URL('./block-shell-habits.mjs', import.meta.url),
);

/** The hook's exit code for a Bash command: 2 = refused, 0 = let through. */
function runHook(command) {
  const input = JSON.stringify({ tool_name: 'Bash', tool_input: { command } });
  return spawnSync(process.execPath, [HOOK], { input }).status;
}

const REFUSED = [
  [
    'sed -i with ; inside its quoted script',
    'sed -i "s/^import a;/import b;/; s/x/y/" apps/api/src/a.dto.ts',
  ],
  ['sed -i with | inside its quoted script', "sed -i 's/a|b/c/' src/x.tsx"],
  ['plain sed -i', 'sed -i "s/a/b/" src/x.ts'],
];

const LET_THROUGH = [
  ['grep with ; in its pattern', 'grep -n "a; b" src/x.ts | head'],
  ['sed reading a .ts file', 'sed -n 1,20p src/x.ts'],
  [
    'sed -i on markdown, then reading a .ts file',
    'sed -i "s/a/b/" notes.md; cat src/x.ts',
  ],
];

for (const [name, command] of REFUSED) {
  test(`refuses ${name}`, () => assert.equal(runHook(command), 2));
}
for (const [name, command] of LET_THROUGH) {
  test(`lets through ${name}`, () => assert.equal(runHook(command), 0));
}
