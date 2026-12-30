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
  ['git checkout of a file from HEAD', 'git checkout HEAD src/x.ts'],
  ['git checkout -f', 'git checkout -f main'],
  ['git switch --discard-changes', 'git switch --discard-changes main'],
  ['git switch -f', 'git switch -f main'],
  ['git rm of a folder', 'git rm -rf apps/api/src'],
  ['git rm --cached', 'git rm -q --cached src/x.ts'],
  ['git stash', 'git stash'],
  ['git stash push', 'git stash push -u'],
  ['git stash drop', 'git diff HEAD; git stash drop'],
  ['git clean', 'git clean -fd'],
  [
    'a Python heredoc that writes a .ts file',
    "python - <<'E'\nopen('src/a.ts','w').write('x')\nE",
  ],
  [
    'a Node one-liner that writes a .ts file',
    `(cd apps/api && node -e "const fs = require('fs'); fs.writeFileSync('a.ts', 'x')")`,
  ],
  [
    'a script that gets the .ts path as an argument',
    "python - src/a.ts <<'E'\nimport sys\nopen(sys.argv[1], 'w').write('x')\nE",
  ],
  [
    'a script that gets the .ts path from a shell variable',
    `F=src/a.ts; node -e "require('fs').writeFileSync(process.argv[1], 'x')" "$F"`,
  ],
  [
    'a script file created by a heredoc, then run on a .ts path',
    `cat > "$TEMP/fix.py" <<'E'\nimport sys\nopen(sys.argv[1], 'w').write('x')\nE\npython "$TEMP/fix.py" src/a.ts && bun run lint`,
  ],
];

const LET_THROUGH = [
  [
    'a script file created by a heredoc that only reads, then run on a .ts path',
    "cat > count.py <<'E'\nimport sys\nprint(len(open(sys.argv[1]).read()))\nE\npython count.py src/a.ts",
  ],
  [
    'a script file that writes, then a test run on a .ts path',
    "cat > fix.py <<'E'\nopen('notes.md', 'w').write('x')\nE\npython fix.py; bun test src/a.test.ts",
  ],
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
    'git checkout of a new branch from another',
    'git checkout -b feat/x origin/main',
  ],
  ['git checkout with a redirect', 'git checkout main 2>/dev/null'],
  ['git switch', 'git switch main'],
  ['git stash list', 'git stash list'],
  ['git stash show', 'git stash show -p'],
  ['git clean -n', 'git clean -nd'],
  [
    'a commit message naming git reset',
    'git commit -m "docs: never git reset"',
  ],
  ['grep for git reset', 'grep -n "git reset" .claude/hooks/x.mjs'],
  [
    'a script that writes a .mjs file, then a grep of a .ts file',
    "python - <<'E'\nopen('a.mjs','w').write('x')\nE\ngrep -n x src/a.ts",
  ],
  [
    'a heredoc whose text names a .ts file and a write, then a script run',
    "cat > a.mjs <<'E'\nconst sample = \"open('b.ts','w')\";\nE\nnode a.mjs",
  ],
];

for (const [name, command] of REFUSED) {
  test(`refuses ${name}`, () => assert.equal(runHook(command), 2));
}
for (const [name, command] of LET_THROUGH) {
  test(`lets through ${name}`, () => assert.equal(runHook(command), 0));
}
