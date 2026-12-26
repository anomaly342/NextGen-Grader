import type { Language } from '@repo/prisma';
import {
  codeToTokensBase,
  type BundledLanguage,
  type ThemedToken,
  type ThemeRegistration,
} from 'shiki';

/** The Shiki grammar of each Classroom language. */
const GRAMMARS = {
  C11: 'c',
  CPP17: 'cpp',
  JAVA: 'java',
  PYTHON3: 'python',
} as const satisfies Record<Language, BundledLanguage>;

/** Two colours only, from the page's own tokens: keywords in the brand colour, comments muted. */
const THEME: ThemeRegistration = {
  name: 'nextgen-grader',
  type: 'light',
  fg: 'var(--foreground)',
  bg: 'var(--card)',
  settings: [
    { settings: { foreground: 'var(--foreground)' } },
    {
      scope: [
        'keyword',
        'storage',
        'support.type',
        'constant.language',
        'punctuation.definition.directive',
      ],
      settings: { foreground: 'var(--primary)' },
    },
    {
      scope: ['keyword.operator'],
      settings: { foreground: 'var(--foreground)' },
    },
    {
      scope: ['comment', 'punctuation.definition.comment'],
      settings: { foreground: 'var(--muted-foreground)' },
    },
  ],
};

/** A run of one line's characters in one CSS colour. */
type CodeToken = Pick<ThemedToken, 'content' | 'color'>;

/**
 * `source` split into lines of coloured tokens, neighbours of one colour
 * joined, without the empty line after a final newline. Server-only: Shiki's
 * grammars stay out of the browser.
 */
export async function highlightCode(
  source: string,
  language: Language,
): Promise<readonly (readonly CodeToken[])[]> {
  const lines = await codeToTokensBase(source.replace(/\r?\n$/, ''), {
    lang: GRAMMARS[language],
    theme: THEME,
  });
  return lines.map((line) => {
    const tokens: CodeToken[] = [];
    for (const { content, color } of line) {
      const last = tokens.at(-1);
      if (last && last.color === color) last.content += content;
      else tokens.push({ content, color });
    }
    return tokens;
  });
}
