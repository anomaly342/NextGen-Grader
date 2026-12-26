'use client';

import { useCallback } from 'react';

/**
 * Reads and writes one `localStorage` entry holding a JSON object. Works when
 * storage is unavailable (private mode, a full quota, storage turned off) or the
 * entry is broken: `readObject` gives an empty object and `writeObject` does nothing.
 */
export function useLocalStorage(key: string) {
  const readObject = useCallback((): Readonly<Record<string, unknown>> => {
    try {
      return parseJsonObject(localStorage.getItem(key));
    } catch {
      return {};
    }
  }, [key]);
  const writeObject = useCallback(
    (value: Readonly<Record<string, unknown>>): void => {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Nothing to recover: the caller's state (the URL) still holds the value.
      }
    },
    [key],
  );
  return { readObject, writeObject };
}

/** The object `text` holds as JSON; an empty one for null, broken JSON or anything but an object. */
function parseJsonObject(
  text: string | null,
): Partial<Record<string, unknown>> {
  if (text === null) return {};
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? value : {};
  } catch {
    return {};
  }
}
