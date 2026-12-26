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
  ['git reset after a diff', 'git add -A; git diff HEAD; git reset -q -N'],
  ['git reset --hard', 'git reset --hard HEAD'],
  ['git reset with -C', 'git -C "D:/repo" reset -- GLOSSARY.md'],
  ['git add -N', 'git add -N . && git diff HEAD --stat'],
  ['git add --intent-to-add', 'git add --intent-to-add src/x.ts'],
  ['git restore --staged', 'git restore --staged GLOSSARY.md'],
  ['git checkout -- path', 'git checkout -- src/x.ts'],
  ['git checkout .', 'git checkout .'],
];

const LET_THROUGH = [
  ['grep with ; in its pattern', 'grep -n "a; b" src/x.ts | head'],
  ['sed reading a .ts file', 'sed -n 1,20p src/x.ts'],
  [
    'sed -i on markdown, then reading a .ts file',
    'sed -i "s/a/b/" notes.md; cat src/x.ts',
  ],
  [
    'sed -i on markdown, then a .ts file on the next line',
    'sed -i s/a/b/ notes.md\nbunx prettier --check src/x.ts',
  ],
  ['git diff HEAD', 'git diff HEAD --stat && git ls-files --others'],
  ['git add of paths', 'git add GLOSSARY.md bun.lock'],
  ['git checkout of a branch', 'git checkout -b feat/x'],
  [
    'a commit message naming git reset',
    'git commit -m "docs: never git reset"',
  ],
  ['grep for git reset', 'grep -n "git reset" .claude/hooks/x.mjs'],
];

for (const [name, command] of REFUSED) {
  test(`refuses ${name}`, () => assert.equal(runHook(command), 2));
}
for (const [name, command] of LET_THROUGH) {
  test(`lets through ${name}`, () => assert.equal(runHook(command), 0));
}
