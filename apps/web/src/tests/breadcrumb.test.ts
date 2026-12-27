import { describe, expect, test } from 'bun:test';
import { getKnownCrumbs } from '@/lib/breadcrumb';

const ROOT = { label: 'Root', href: '/root' };
const PARENT = { label: 'Parent', href: '/parent' };
const CHILD = { label: 'Child', href: '/child' };

describe('getKnownCrumbs', () => {
  test('going deeper keeps every crumb as a parent', () => {
    expect(getKnownCrumbs([ROOT, PARENT], '/child', 2)).toEqual({
      crumbs: [ROOT, PARENT],
      isComplete: false,
    });
  });

  test('going back up cuts the trail at the page', () => {
    expect(getKnownCrumbs([ROOT, PARENT, CHILD], '/parent', 1)).toEqual({
      crumbs: [ROOT, PARENT],
      isComplete: true,
    });
  });

  test('a sibling page keeps only the shared parents', () => {
    expect(getKnownCrumbs([ROOT, PARENT, CHILD], '/other-child', 2)).toEqual({
      crumbs: [ROOT, PARENT],
      isComplete: false,
    });
  });

  test('knows nothing on a fresh load', () => {
    expect(getKnownCrumbs([], '/child', 2)).toEqual({
      crumbs: [],
      isComplete: false,
    });
  });
});
