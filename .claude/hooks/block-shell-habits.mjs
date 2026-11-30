// PreToolUse hook (Bash, PowerShell): refuses shell commands that keep failing here.
// A pattern match that stops the habit, not a security boundary.
import { readFileSync } from 'node:fs';

/** Ways a shell command writes a TypeScript file. The shell drops backslashes and a failed rewrite goes unnoticed. */
const WRITE_PATTERNS = [
  // sed -i, sed -Ei, sed --in-place … file.ts
  /\bsed\s[^|;&\n]*?(?:-[a-zA-Z]*i\b|--in-place)[^|;&]*\.tsx?\b/,
  // > file.ts, >> "dir with space/file.ts" (not =>, ->, 2>, >&)
  /(?<![-=<\d&])>{1,2}\s*(?:"[^"\n]*\.tsx?"|'[^'\n]*\.tsx?'|[^\s"'|;&<>()]+\.tsx?\b)/,
  /\btee\s[^|;&\n]*\.tsx?\b/,
  /\b(?:Set-Content|Add-Content|Out-File)\b[^|;\n]*\.tsx?\b/i,
  // The path is usually in a variable, so any use counts.
  /\[(?:System\.)?IO\.File\]::(?:WriteAll|AppendAll)\w+\(/i,
];

/** `npx tsc`, `npx --no-install tsc`, `bunx tsc` where a command starts, so a search or a message that only mentions it passes. It can find no TypeScript and check nothing. */
const NPX_TSC_PATTERN =
  /(?:^|[\n;&|({])\s*(?:npx|bunx)(?:\.cmd)?\s+(?:-\S+\s+)*tsc(?![\w-])/;

/** Refuses the command with `message`. */
function block(message) {
  console.error(message);
  process.exit(2);
}

const { tool_input: toolInput } = JSON.parse(readFileSync(0, 'utf8'));
const command = toolInput?.command ?? '';

if (WRITE_PATTERNS.some((pattern) => pattern.test(command))) {
  block(
    'Edit .ts/.tsx files with the Edit tool (replace_all for a rename) and create them with Write. ' +
      'Shell rewrites drop backslashes on this machine.',
  );
}
if (NPX_TSC_PATTERN.test(command)) {
  block(
    "Type-check with the workspace script: (cd <workspace> && bun run check-types). To check a scratch file, put it in that workspace's src/ first.",
  );
}
