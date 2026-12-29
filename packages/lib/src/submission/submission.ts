import type { Language, ModelRow } from '@repo/prisma';

/** A judge file's text, cut short past a few KB. */
export interface CutText {
  readonly text: string;
  readonly isCut: boolean;
}

/** How a Submission did on one test case. */
export type SubmissionResult = Readonly<
  Pick<ModelRow<'Result'>, 'verdict' | 'timeMs' | 'memoryKb'>
> & {
  /** The test case's points when accepted, else 0. */
  readonly earnedPoints: number;
  /** What the program printed; null when Hidden, or when nothing was kept. */
  readonly output: CutText | null;
};

/** One test case of a Submission. */
export type SubmissionTestcase = Readonly<
  Pick<
    ModelRow<'Testcase'>,
    'position' | 'visibility' | 'timeLimitMs' | 'memoryLimitMb'
  >
> & {
  /** Its share of the Problem's `maxScore`; may be a fraction. */
  readonly points: number;
  /** null when Hidden. */
  readonly input: CutText | null;
  /** The expected output, not the program's (`result.output`); null when Hidden. */
  readonly output: CutText | null;
  /** null until it is judged. */
  readonly result: SubmissionResult | null;
};

/** One of the Student's own Submissions (`GET /submissions/:id`). */
export type Submission = Readonly<
  Pick<ModelRow<'Submission'>, 'id' | 'status' | 'compilerMessage'>
> & {
  /** ISO UTC. */
  readonly createdAt: string;
  /** After the late rules; null unless `DONE`. */
  readonly score: number | null;
  /** Before the late rules; null unless `DONE`. */
  readonly rawScore: number | null;
  readonly isLate: boolean;
  /** Whether a judge is running right now, whatever the status. */
  readonly hasHealthyWorker: boolean;
  readonly problem: Readonly<
    Pick<
      ModelRow<'Problem'>,
      'id' | 'title' | 'maxScore' | 'timeLimitMs' | 'memoryLimitMb'
    > &
      Pick<
        ModelRow<'SectionProblem'>,
        'allowLateSubmissions' | 'latePenaltyPct'
      >
  >;
  readonly classroom: Readonly<Pick<ModelRow<'Classroom'>, 'id' | 'name'>> & {
    readonly language: Language;
    readonly sectionNumber: ModelRow<'Section'>['number'];
  };
  /** In order. */
  readonly testcases: readonly SubmissionTestcase[];
};
