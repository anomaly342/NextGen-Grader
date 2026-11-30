// PreToolUse hook (Bash, PowerShell): refuses shell commands that write .ts/.tsx
// files, because the shell drops backslashes and a failed rewrite goes unnoticed.
// A pattern match that stops the habit, not a security boundary.
import { readFileSync } from 'node:fs';

/** Ways a shell command writes a TypeScript file. */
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

const { tool_input: toolInput } = JSON.parse(readFileSync(0, 'utf8'));
const command = toolInput?.command ?? '';

if (WRITE_PATTERNS.some((pattern) => pattern.test(command))) {
  console.error(
    'Edit .ts/.tsx files with the Edit tool (replace_all for a rename) and create them with Write. ' +
      'Shell rewrites drop backslashes on this machine.',
  );
  process.exit(2);
}
