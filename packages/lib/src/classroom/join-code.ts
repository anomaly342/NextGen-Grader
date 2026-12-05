/**
 * How many characters a Join code has. Copied, with the alphabet, in
 * `packages/prisma/src/seeds/my-classrooms.ts`, which cannot import lib.
 */
export const JOIN_CODE_LENGTH = 5;

/** 31 letters and digits a Join code is made of, without look-alikes (0, O, 1, I, L). Seed copy: see above. */
export const JOIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * A typed or pasted Join code as Sections store it: every whitespace character
 * removed and letters in uppercase. It does not cut the code to length, so a
 * code with an extra character matches no Section.
 */
export function normalizeJoinCode(typed: string): string {
  return typed.replace(/\s+/g, '').toUpperCase();
}
