// PreToolUse hook (Bash, PowerShell): refuses shell commands that keep failing here.
// A pattern match that stops the habit, not a security boundary.
import { readFileSync } from 'node:fs';

/** Ways a shell command writes a TypeScript file. The shell drops backslashes and a failed rewrite goes unnoticed. */
const WRITE_PATTERNS = [
  // sed -i, sed -Ei, sed --in-place … file.ts
  /\bsed\s[^|;&\n]*?(?:-[a-zA-Z]*i\b|--in-place)[^|;&\n]*\.tsx?\b/,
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

/** A Python, Node or Bun run at the start of a command, so a search for the calls below passes. */
const SCRIPT_RUN_PATTERN =
  /(?:^|[\n;&|({])\s*(?:python3?|py|node|bun|deno)(?:\.exe)?\s/;

/** A call in a script that writes a file. */
const SCRIPT_WRITE_PATTERN =
  /\bopen\([^)\n]*,\s*(?:mode\s*=\s*)?['"][wax]|\.write_text\(|\b(?:write|append)File(?:Sync)?\(|\bBun\.write\(/;

const TS_FILE_PATTERN = /\.tsx?\b/;

/** `cd` where a command starts. It moves every later call, so a search from the wrong directory finds nothing. */
const CHANGE_DIRECTORY_PATTERN =
  /(?:^|[\n;&|{(])\s*(?:cd|chdir|sl|Set-Location)(?![\w./\\-])/i;

/** Bash text that is data, not a command: heredoc bodies, then escapes and quoted strings. */
const BASH_HEREDOC_PATTERN =
  /<<-?\s*(['"]?)(\w+)\1(.*)\n[\s\S]*?\n\s*\2(?=\n|$)/g;
const BASH_QUOTED_PATTERN = /\\[\s\S]|"(?:\\[\s\S]|[^"\\])*"|'[^']*'/g;

/** The same for PowerShell: here-strings, then backtick escapes and quoted strings. */
const POWERSHELL_HERE_STRING_PATTERN = /@(['"])\r?\n[\s\S]*?\n\1@/g;
const POWERSHELL_QUOTED_PATTERN = /`[\s\S]|"(?:`[\s\S]|[^"`])*"|'[^']*'/g;

/** A git subcommand where a command starts, after any global options (`-C <dir>`, `--no-pager`), with its arguments. */
const GIT_COMMAND_PATTERN =
  /(?:^|[\n;&|({])\s*git(?:\.exe)?((?:\s+(?:-[Cc]\s+\S+|--?[\w-]+(?:=\S+)?))*)\s+([\w-]+)([^\n;&|)]*)/gi;

/** `-f`, `-qf` or `--force` in a git command's arguments. */
const FORCE_FLAG_PATTERN = /\s(?:-\w*f|--force)\b/;

/** Whether `git checkout <args>` names a file after a commit (`HEAD a.ts`). Creating a branch takes two names as well. */
function isCheckingOutPath(args) {
  if (/\s(?:-[bBt]|--orphan|--track)\b/.test(args)) return false;
  const names = args
    .replace(/\d*[<>]+\s*\S*/g, '')
    .split(/\s+/)
    .filter((word) => word !== '' && !word.startsWith('-'));
  return names.length > 1;
}

/** Whether `git <subcommand> <args>` rewrites the index or discards changes. */
function isIndexRewrite(subcommand, args) {
  switch (subcommand.toLowerCase()) {
    case 'reset':
    case 'restore':
      return true;
    case 'add':
      return /(?:^|\s)(?:-N\b|--intent-to-add\b|-\w*N)/.test(args);
    case 'rm':
      return true;
    case 'checkout':
      return (
        /(?:^|\s)(?:--|\.)(?:\s|$)/.test(args) ||
        FORCE_FLAG_PATTERN.test(args) ||
        isCheckingOutPath(args)
      );
    case 'switch':
      return (
        FORCE_FLAG_PATTERN.test(args) || /\s--discard-changes\b/.test(args)
      );
    case 'stash':
      return !/^\s+(?:list|show)\b/.test(args);
    case 'clean':
      return !/\s(?:-\w*n\w*|--dry-run)\b/.test(args);
    default:
      return false;
  }
}

/** Whether the command rewrites the index or discards working-tree changes. Quoted text (a commit message) is data. */
function isRewritingGitIndex(command, isPowerShell) {
  const code = isPowerShell
    ? command
        .replace(POWERSHELL_HERE_STRING_PATTERN, '_')
        .replace(POWERSHELL_QUOTED_PATTERN, '_')
    : command
        .replace(BASH_HEREDOC_PATTERN, '_$3')
        .replace(BASH_QUOTED_PATTERN, '_');
  return [...code.matchAll(GIT_COMMAND_PATTERN)].some(
    ([, , subcommand, args]) => isIndexRewrite(subcommand, args),
  );
}

/** Innermost `( … )`. */
const SUBSHELL_PATTERN = /\([^()]*\)/g;

/** Whether the command changes the shell's own directory. A Bash subshell does not; PowerShell parentheses do. */
function isChangingDirectory(command, isPowerShell) {
  if (isPowerShell) {
    const code = command
      .replace(POWERSHELL_HERE_STRING_PATTERN, '_')
      .replace(POWERSHELL_QUOTED_PATTERN, '_');
    return CHANGE_DIRECTORY_PATTERN.test(code);
  }
  let code = command
    .replace(BASH_HEREDOC_PATTERN, '_$3')
    .replace(BASH_QUOTED_PATTERN, '_');
  while (code.search(SUBSHELL_PATTERN) !== -1) {
    code = code.replace(SUBSHELL_PATTERN, '_');
  }
  return CHANGE_DIRECTORY_PATTERN.test(code);
}

/**
 * The command with `|`, `;`, `&` and line breaks inside quoted strings blanked out. The write patterns stop at those
 * separators, so without this `sed -i "s/a/b/; s/c/d/" file.ts` slips through at the `;` in its script.
 */
function blankQuotedSeparators(command, isPowerShell) {
  const quotedPattern = isPowerShell
    ? POWERSHELL_QUOTED_PATTERN
    : BASH_QUOTED_PATTERN;
  return command.replace(quotedPattern, (quoted) =>
    quoted.replace(/[|;&\r\n]/g, ' '),
  );
}

/**
 * The command's statements. `text` is a statement as written, with its heredoc; `code` has each heredoc and quoted
 * string swapped for a placeholder, so what they contain neither splits a statement nor looks like a command.
 */
function splitStatements(command, isPowerShell) {
  const held = [];
  const hold = (data) => `\0${held.push(data) - 1}\0`;
  const code = isPowerShell
    ? command
        .replace(POWERSHELL_HERE_STRING_PATTERN, hold)
        .replace(POWERSHELL_QUOTED_PATTERN, hold)
    : command
        .replace(BASH_HEREDOC_PATTERN, hold)
        .replace(BASH_QUOTED_PATTERN, hold);
  const restore = (text) =>
    text.replace(/\0(\d+)\0/g, (_, index) => restore(held[index]));
  return code
    .split(/[;\n]|&&|\|\|/)
    .map((statement) => ({ code: statement, text: restore(statement) }));
}

/** `F=src/a.ts`, `$f = 'src/a.ts'`: a later script may write the path it holds. */
const ASSIGNMENT_PATTERN = /^\s*(?:export\s+|\$)?\w+\s*=/;

/** `cat > "$TEMP/fix.py" <<'E'` or `cat <<'E' > fix.py`: the script file that a heredoc creates. */
const CREATED_SCRIPT_PATTERN = /^[^\n]*>\s*[^\n>]*?([\w.-]+\.(?:py|[cm]?js))\b/;

/** Names of the script files that the statements create and that write a file when run. */
function getCreatedWriterNames(statements) {
  return statements
    .filter(({ text }) => SCRIPT_WRITE_PATTERN.test(text))
    .map(({ text }) => text.trimStart().match(CREATED_SCRIPT_PATTERN)?.[1])
    .filter((name) => name !== undefined);
}

/** Whether the command runs a script that writes a TypeScript file. Judged per statement: a later `grep x src/a.ts` says nothing about what the script writes. */
function isRewritingByScript(command, isPowerShell) {
  const statements = splitStatements(command, isPowerShell);
  const writerNames = getCreatedWriterNames(statements);
  const assignments = statements
    .filter(({ code }) => ASSIGNMENT_PATTERN.test(code))
    .map(({ text }) => text)
    .join('\n');
  return statements.some(
    ({ code, text }) =>
      SCRIPT_RUN_PATTERN.test(code) &&
      (SCRIPT_WRITE_PATTERN.test(text) ||
        writerNames.some((name) => text.includes(name))) &&
      TS_FILE_PATTERN.test(`${text}\n${assignments}`),
  );
}

/** Refuses the command with `message`. */
function block(message) {
  console.error(message);
  process.exit(2);
}

const { tool_name: toolName, tool_input: toolInput } = JSON.parse(
  readFileSync(0, 'utf8'),
);
const command = toolInput?.command ?? '';

if (isChangingDirectory(command, toolName === 'PowerShell')) {
  block(
    'Commands already start at the repo root. Run in another directory from a Bash subshell: (cd <workspace> && …). ' +
      'From PowerShell use `bun run --cwd <workspace>` or `git -C <directory>`.',
  );
}
if (isRewritingGitIndex(command, toolName === 'PowerShell')) {
  block(
    "The index and working tree hold the user's staged and unstaged work: leave them as they are. " +
      'To see every change, read `git diff HEAD` and list new files with `git ls-files --others --exclude-standard`. ' +
      'Delete a file with plain `rm`.',
  );
}
const writeCheckedCommand = blankQuotedSeparators(
  command,
  toolName === 'PowerShell',
);
if (
  WRITE_PATTERNS.some((pattern) => pattern.test(writeCheckedCommand)) ||
  isRewritingByScript(command, toolName === 'PowerShell')
) {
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
