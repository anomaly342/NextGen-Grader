import { describe, expect, test } from 'bun:test';
import { getGradeFigures, getGradeParts, type GradeItem } from './grades.ts';

/** An opened Mandatory assignment, solved in time for its max score. */
const MANDATORY_ITEM: GradeItem = {
  problemId: 1,
  problemKind: 'MANDATORY',
  position: 1,
  title: 'Sum of Two Numbers',
  maxScore: 100,
  bestScore: 100,
  status: 'SOLVED',
};

/** An opened Optional assignment, solved in time for its max score. */
const OPTIONAL_ITEM: GradeItem = {
  ...MANDATORY_ITEM,
  problemId: 11,
  problemKind: 'OPTIONAL',
  title: 'Matrix Spiral',
};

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

describe('getGradeParts', () => {
  test('counts a Problem with no Try as 0 of its max score in the Mandatory part', () => {
    // Given 240 of 250 pts on one Problem and no Try on another of 50 pts
    const items: GradeItem[] = [
      { ...MANDATORY_ITEM, maxScore: 250, bestScore: 240, status: 'TRIED' },
      {
        ...MANDATORY_ITEM,
        problemId: 2,
        position: 2,
        maxScore: 50,
        bestScore: null,
        status: 'NOT_TRIED',
      },
    ];
    // When the parts are described
    const [mandatoryPart] = getGradeParts({
      gradingMode: 'MANDATORY_AND_OPTIONAL',
      mandatoryPoints: 15,
      mandatoryShare: 12,
      optional: { points: 5, target: 500, share: 0 },
      total: 12,
      items,
    });
    // Then the working is out of both max scores
    expect(mandatoryPart).toEqual({
      problemKind: 'MANDATORY',
      title: 'Mandatory',
      points: 15,
      share: 12,
      score: 240,
      maxScore: 300,
      working: {
        earned: '240 of 300 pts earned',
        result: '240 / 300 × 15 = 12.0',
      },
      items,
    });
  });

  test('works out the Optional part from its own Problems, over the target', () => {
    // Given 320 of 400 Optional pts, a target of 500 and a Mandatory Problem
    const optionalItems: GradeItem[] = [
      { ...OPTIONAL_ITEM, maxScore: 300, bestScore: 250, status: 'TRIED' },
      {
        ...OPTIONAL_ITEM,
        problemId: 12,
        position: 2,
        bestScore: 70,
        status: 'TRIED',
      },
    ];
    // When the parts are described
    const actualParts = getGradeParts({
      gradingMode: 'MANDATORY_AND_OPTIONAL',
      mandatoryPoints: 15,
      mandatoryShare: 15,
      optional: { points: 5, target: 500, share: 3.2 },
      total: 18.2,
      items: [MANDATORY_ITEM, ...optionalItems],
    });
    // Then each part has only its own Problems, Mandatory first
    expect(actualParts).toEqual([
      {
        problemKind: 'MANDATORY',
        title: 'Mandatory',
        points: 15,
        share: 15,
        score: 100,
        maxScore: 100,
        working: {
          earned: '100 of 100 pts earned',
          result: '100 / 100 × 15 = 15.0',
        },
        items: [MANDATORY_ITEM],
      },
      {
        problemKind: 'OPTIONAL',
        title: 'Optional',
        points: 5,
        share: 3.2,
        score: 320,
        maxScore: 400,
        working: {
          earned: '320 pts earned, target 500',
          result: '320 / 500 × 5 = 3.2',
        },
        items: optionalItems,
      },
    ]);
  });

  test('says the target is passed instead of a sum that would not add up', () => {
    // Given 550 Optional pts, over a target of 500 worth 5 points
    // When the parts are described
    const [, optionalPart] = getGradeParts({
      gradingMode: 'MANDATORY_AND_OPTIONAL',
      mandatoryPoints: 15,
      mandatoryShare: 0,
      optional: { points: 5, target: 500, share: 5 },
      total: 5,
      items: [{ ...OPTIONAL_ITEM, maxScore: 550, bestScore: 550 }],
    });
    // Then the points are full
    expect(optionalPart?.working).toEqual({
      earned: '550 pts earned, target 500',
      result: 'Target passed, so full 5.0',
    });
  });

  test('calls the Optional part a bonus in Mandatory-and-bonus', () => {
    // Given a Classroom whose Optional points are a bonus
    // When the parts are described
    const actualParts = getGradeParts({
      gradingMode: 'MANDATORY_AND_BONUS',
      mandatoryPoints: 15,
      mandatoryShare: 15,
      optional: { points: 3, target: 500, share: 0.6 },
      total: null,
      items: [MANDATORY_ITEM, OPTIONAL_ITEM],
    });
    // Then the second part is the bonus, and its Problems are still Optional
    expect(
      actualParts.map(({ title, problemKind }) => ({ title, problemKind })),
    ).toEqual([
      { title: 'Mandatory', problemKind: 'MANDATORY' },
      { title: 'Bonus', problemKind: 'OPTIONAL' },
    ]);
  });

  test('has only the Mandatory part in All-mandatory', () => {
    // Given a Classroom with no Optional part
    // When the parts are described
    const actualParts = getGradeParts({
      gradingMode: 'ALL_MANDATORY',
      mandatoryPoints: 15,
      mandatoryShare: 15,
      optional: null,
      total: null,
      items: [MANDATORY_ITEM],
    });
    // Then there is no empty Optional part
    expect(actualParts.map(({ title }) => title)).toEqual(['Mandatory']);
  });

  test('has no working for a part with no opened Problem', () => {
    // Given a Section where nothing has opened
    // When the parts are described
    const actualParts = getGradeParts({
      gradingMode: 'MANDATORY_AND_OPTIONAL',
      mandatoryPoints: 15,
      mandatoryShare: 0,
      optional: { points: 5, target: 500, share: 0 },
      total: 0,
      items: [],
    });
    // Then both parts are there, empty, without a "0 / 0" sum
    expect(actualParts).toEqual([
      {
        problemKind: 'MANDATORY',
        title: 'Mandatory',
        points: 15,
        share: 0,
        score: 0,
        maxScore: 0,
        working: null,
        items: [],
      },
      {
        problemKind: 'OPTIONAL',
        title: 'Optional',
        points: 5,
        share: 0,
        score: 0,
        maxScore: 0,
        working: null,
        items: [],
      },
    ]);
  });
});
