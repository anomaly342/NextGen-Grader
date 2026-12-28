import { describe, expect, test } from 'bun:test';
import { getOptionalProgressText } from './optional-progress.ts';

describe('getOptionalProgressText', () => {
  test('says how far the Optional score still has to go', () => {
    // Given an Optional score of 120 against a 300 target that counts toward the total
    const inputPoints = 120;
    // When the progress is written
    const actualText = getOptionalProgressText(
      'MANDATORY_AND_OPTIONAL',
      inputPoints,
      300,
    );
    // Then it gives the amount and what is left to reach
    expect(actualText).toEqual({
      amount: '120 of 300 pts',
      goal: 'reach 300 pts for full Optional points',
      isReached: false,
    });
  });

  test('shows points made fractional by a late penalty to two decimals', () => {
    // Given an Optional score with a long fraction
    const inputPoints = 100 / 3;
    // When the progress is written
    const actualText = getOptionalProgressText(
      'MANDATORY_AND_OPTIONAL',
      inputPoints,
      300,
    );
    // Then the amount is rounded to two decimals
    expect(actualText.amount).toBe('33.33 of 300 pts');
  });

  test('says the full Optional points are reached at the target', () => {
    // Given an Optional score that reached the target
    const inputPoints = 300;
    // When the progress is written
    const actualText = getOptionalProgressText(
      'MANDATORY_AND_OPTIONAL',
      inputPoints,
      300,
    );
    // Then it says so
    expect(actualText).toEqual({
      amount: '300 of 300 pts',
      goal: 'full Optional points reached',
      isReached: true,
    });
  });

  test.each([
    [120, 'reach 300 pts for the full bonus'],
    [300, 'full bonus reached'],
  ])(
    'words %d points as a bonus when Optional is a bonus',
    (inputPoints, expectedGoal) => {
      // Given a Classroom whose Optional part is a bonus
      // When the progress is written
      const actualText = getOptionalProgressText(
        'MANDATORY_AND_BONUS',
        inputPoints,
        300,
      );
      // Then the goal speaks of the bonus
      expect(actualText.goal).toBe(expectedGoal);
    },
  );
});
