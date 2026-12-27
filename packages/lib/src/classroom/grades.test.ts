import { describe, expect, test } from 'bun:test';
import {
  getGradeFigures,
  getMandatoryWorking,
  getOptionalWorking,
} from './grades.ts';

describe('getGradeFigures', () => {
  test('puts the total before both parts in Mandatory-and-optional, to one decimal', () => {
    // Given shares of 12 out of 15 and 3.25 out of 5
    // When the figures are written
    const actualFigures = getGradeFigures({
      gradingMode: 'MANDATORY_AND_OPTIONAL',
      mandatoryPoints: 15,
      mandatoryShare: 12,
      optional: { points: 5, target: 300, share: 3.25 },
      total: 15.25,
    });
    // Then each is out of its own points, and the total out of both
    expect(actualFigures).toEqual([
      { part: 'TOTAL', label: 'Total', amount: '15.3', outOf: '/ 20' },
      { part: 'MANDATORY', label: 'Mandatory', amount: '12.0', outOf: '/ 15' },
      { part: 'OPTIONAL', label: 'Optional', amount: '3.3', outOf: '/ 5' },
    ]);
  });

  test('shows the bonus on top of the Mandatory points, without a total, in Mandatory-and-bonus', () => {
    // Given a bonus of 1.5 out of 3
    // When the figures are written
    const actualFigures = getGradeFigures({
      gradingMode: 'MANDATORY_AND_BONUS',
      mandatoryPoints: 15,
      mandatoryShare: 12,
      optional: { points: 3, target: 300, share: 1.5 },
      total: null,
    });
    // Then the bonus is a plus with its maximum
    expect(actualFigures).toEqual([
      { part: 'MANDATORY', label: 'Mandatory', amount: '12.0', outOf: '/ 15' },
      { part: 'OPTIONAL', label: 'Bonus', amount: '+1.5', outOf: '(max 3)' },
    ]);
  });

  test('shows only the Mandatory points in All-mandatory', () => {
    // Given a Classroom with no Optional part
    // When the figures are written
    const actualFigures = getGradeFigures({
      gradingMode: 'ALL_MANDATORY',
      mandatoryPoints: 15,
      mandatoryShare: 0,
      optional: null,
      total: null,
    });
    // Then there is no total and no Optional figure
    expect(actualFigures).toEqual([
      { part: 'MANDATORY', label: 'Mandatory', amount: '0.0', outOf: '/ 15' },
    ]);
  });
});

describe('getMandatoryWorking', () => {
  test('works out the Mandatory points from the Best scores over the max scores', () => {
    // Given 240 of 300 pts worth 15 points
    // When the working is written
    const actualWorking = getMandatoryWorking(240, 300, 15, 12);
    // Then it shows the pts earned and the sum with them
    expect(actualWorking).toEqual({
      earned: '240 of 300 pts earned',
      result: '240 / 300 × 15 = 12.0',
    });
  });
});

describe('getOptionalWorking', () => {
  test('works out the Optional points from the Best scores over the target', () => {
    // Given 320 pts of a 500 target worth 5 points
    // When the working is written
    const actualWorking = getOptionalWorking(320, {
      points: 5,
      target: 500,
      share: 3.2,
    });
    // Then it shows the pts earned, the target and the sum with them
    expect(actualWorking).toEqual({
      earned: '320 pts earned, target 500',
      result: '320 / 500 × 5 = 3.2',
    });
  });

  test('says the target is passed instead of a sum that would not add up', () => {
    // Given 550 pts of a 500 target worth 5 points
    // When the working is written
    const actualWorking = getOptionalWorking(550, {
      points: 5,
      target: 500,
      share: 5,
    });
    // Then the points are full
    expect(actualWorking).toEqual({
      earned: '550 pts earned, target 500',
      result: 'Target passed, so full 5.0',
    });
  });
});
