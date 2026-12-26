import type { Language } from '@repo/prisma';

/** The one file extension a Submission may have, by the Classroom's language. */
export const SOURCE_FILE_EXTENSION: Readonly<Record<Language, string>> = {
  C11: '.c',
  CPP17: '.cpp',
  JAVA: '.java',
  PYTHON3: '.py',
};

/** Whether a file called `fileName` is in `language`, by its extension in any case. */
export function isSourceFileName(
  fileName: string,
  language: Language,
): boolean {
  return fileName.toLowerCase().endsWith(SOURCE_FILE_EXTENSION[language]);
}

/** The largest source file a Submission may have: 64 KB. */
export const MAX_SOURCE_FILE_BYTES = 64 * 1024;

/** A file's size as shown beside its name: `512 B`, `3.2 KB`. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Number((bytes / 1024).toFixed(1))} KB`;
}

/** Comments, text blocks, strings and chars, matched together so a comment mark inside a string is not a comment. */
const JAVA_COMMENT_OR_LITERAL =
  /\/\/.*|\/\*[\s\S]*?\*\/|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g;

const PUBLIC_MAIN_CLASS =
  /\bpublic\s+(?:(?:final|abstract|strictfp)\s+)*class\s+Main(?![\w$])/;

/** Whether Java source declares `public class Main`, the class the judge runs. */
export function hasPublicMainClass(source: string): boolean {
  return PUBLIC_MAIN_CLASS.test(source.replace(JAVA_COMMENT_OR_LITERAL, ' '));
}
