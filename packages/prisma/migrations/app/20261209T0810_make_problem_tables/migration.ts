#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/7d8c9c8587984dbab2660832e886c2d08e836afcb48783ee97080ec715869e03/contract';
import startContract from '../../snapshots/7d8c9c8587984dbab2660832e886c2d08e836afcb48783ee97080ec715869e03/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/9213180f5d202e1674f0a1b6d141e2a8c4b47f897e4dd98c87f0ca6be646210e/contract';
import endContract from '../../snapshots/9213180f5d202e1674f0a1b6d141e2a8c4b47f897e4dd98c87f0ca6be646210e/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Problem',
        columns: [
          col('classroomId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('maxScore', 'int4', {
            notNull: true,
            default: lit(100),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('memoryLimitMb', 'int4', {
            notNull: true,
            default: lit(256),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('statement', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('statementPdfSha1s', 'text[]', {
            notNull: true,
            default: lit([]),
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('testsVersion', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('timeLimitMs', 'int4', {
            notNull: true,
            default: lit(1000),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Problem_statementPdfSha1s_elem_not_null_8b978f99',
            sql`array_position("statementPdfSha1s", NULL) IS NULL`,
          ),
          checkExpression(
            'Problem_statement_present_5e416b0e',
            sql`"statement" IS NOT NULL OR cardinality("statementPdfSha1s") > 0`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Result',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('memoryKb', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('outputDigest', 'character varying', { codecRef: { codecId: 'sql/varchar@1' } }),
          col('submissionId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('testcaseId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('timeMs', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('verdict', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression('Result_outputDigest_not_tombstone_bae1eff4', sql`"outputDigest" <> 'x'`),
          checkExpression(
            'Result_verdict_check_16804082',
            sql`"verdict" IN ('ACCEPTED', 'WRONG_ANSWER', 'TIME_LIMIT', 'MEMORY_LIMIT', 'RUNTIME_ERROR')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'SectionProblem',
        columns: [
          col('allowLateSubmissions', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('classroomId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('lateAfter', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('latePenaltyPct', 'int4', {
            notNull: true,
            default: lit(0),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('opensAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('position', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('problemId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('problemKind', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('sectionId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'SectionProblem_latePenaltyPct_range_f9037389',
            sql`"latePenaltyPct" BETWEEN 0 AND 100`,
          ),
          checkExpression(
            'SectionProblem_problemKind_check_46d5565a',
            sql`"problemKind" IN ('MANDATORY', 'OPTIONAL')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Submission',
        columns: [
          col('compilerMessage', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('problemId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('rawScore', 'float8', { codecRef: { codecId: 'pg/float8@1' } }),
          col('sourceDigest', 'character varying', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('QUEUED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('testsVersion', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Submission_sourceDigest_not_tombstone_4839f84f',
            sql`"sourceDigest" <> 'x'`,
          ),
          checkExpression(
            'Submission_status_check_44d6946b',
            sql`"status" IN ('QUEUED', 'COMPILING', 'JUDGING', 'DONE', 'COMPILE_ERROR', 'JUDGE_ERROR')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Testcase',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('inputDigest', 'character varying', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1' },
          }),
          col('memoryLimitMb', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('outputDigest', 'character varying', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1' },
          }),
          col('position', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('problemId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('timeLimitMs', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('visibility', 'text', {
            notNull: true,
            default: lit('HIDDEN'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('weight', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Testcase_digests_not_tombstone_77ccce49',
            sql`"inputDigest" <> 'x' AND "outputDigest" <> 'x'`,
          ),
          checkExpression(
            'Testcase_visibility_check_af65f02e',
            sql`"visibility" IN ('SAMPLE', 'HIDDEN')`,
          ),
          checkExpression('Testcase_weight_not_negative_257e1cee', sql`"weight" >= 0`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'fsobjects',
        columns: [
          col('description', 'character varying', { codecRef: { codecId: 'sql/varchar@1' } }),
          col('digest', 'character varying', {
            notNull: true,
            codecRef: { codecId: 'sql/varchar@1' },
          }),
          col('loid', 'oid', {
            notNull: true,
            codecRef: { codecId: 'sql/raw@1', typeParams: { sql: 'oid' } },
          }),
        ],
        constraints: [
          primaryKey(['digest']),
          checkExpression('fsobjects_digest_format_6f7e2503', sql`"digest" ~ '^([0-9a-f]{40}|x)$'`),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Problem',
        constraint: 'Problem_id_classroomId_key',
        columns: ['id', 'classroomId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Result',
        constraint: 'Result_submissionId_testcaseId_key',
        columns: ['submissionId', 'testcaseId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'SectionProblem',
        constraint: 'SectionProblem_sectionId_problemId_key',
        columns: ['sectionId', 'problemId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Testcase',
        constraint: 'Testcase_problemId_position_key',
        columns: ['problemId', 'position'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Problem',
        index: 'Problem_classroomId_idx_e4a392d3',
        columns: ['classroomId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Result',
        index: 'Result_outputDigest_idx_01ebceb1',
        columns: ['outputDigest'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Result',
        index: 'Result_submissionId_idx_89cd3f4e',
        columns: ['submissionId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Result',
        index: 'Result_testcaseId_idx_24dfd331',
        columns: ['testcaseId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SectionProblem',
        index: 'SectionProblem_problemId_classroomId_idx_dbb526ed',
        columns: ['problemId', 'classroomId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SectionProblem',
        index: 'SectionProblem_sectionId_classroomId_idx_dc39f82a',
        columns: ['sectionId', 'classroomId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Submission',
        index: 'Submission_problemId_idx_0024556d',
        columns: ['problemId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Submission',
        index: 'Submission_sourceDigest_idx_d6d27fa0',
        columns: ['sourceDigest'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Submission',
        index: 'Submission_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Submission',
        index: 'Submission_userId_in_progress_ca6d2d0c',
        columns: ['userId'],
        extras: { where: sql`"status" IN ('QUEUED', 'COMPILING', 'JUDGING')`, unique: true },
      }),
      this.createIndex({
        schema: 'public',
        table: 'Submission',
        index: 'Submission_userId_problemId_idx_db00dc45',
        columns: ['userId', 'problemId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Testcase',
        index: 'Testcase_inputDigest_idx_6a5c4dbe',
        columns: ['inputDigest'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Testcase',
        index: 'Testcase_outputDigest_idx_01ebceb1',
        columns: ['outputDigest'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Testcase',
        index: 'Testcase_problemId_idx_0024556d',
        columns: ['problemId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Problem',
        foreignKey: {
          name: 'Problem_classroomId_fkey',
          columns: ['classroomId'],
          references: { schema: 'public', table: 'Classroom', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Result',
        foreignKey: {
          name: 'Result_submissionId_fkey',
          columns: ['submissionId'],
          references: { schema: 'public', table: 'Submission', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Result',
        foreignKey: {
          name: 'Result_testcaseId_fkey',
          columns: ['testcaseId'],
          references: { schema: 'public', table: 'Testcase', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Result',
        foreignKey: {
          name: 'Result_outputDigest_fkey',
          columns: ['outputDigest'],
          references: { schema: 'public', table: 'fsobjects', columns: ['digest'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SectionProblem',
        foreignKey: {
          name: 'SectionProblem_sectionId_classroomId_fkey',
          columns: ['sectionId', 'classroomId'],
          references: { schema: 'public', table: 'Section', columns: ['id', 'classroomId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SectionProblem',
        foreignKey: {
          name: 'SectionProblem_problemId_classroomId_fkey',
          columns: ['problemId', 'classroomId'],
          references: { schema: 'public', table: 'Problem', columns: ['id', 'classroomId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Submission',
        foreignKey: {
          name: 'Submission_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Submission',
        foreignKey: {
          name: 'Submission_problemId_fkey',
          columns: ['problemId'],
          references: { schema: 'public', table: 'Problem', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Submission',
        foreignKey: {
          name: 'Submission_sourceDigest_fkey',
          columns: ['sourceDigest'],
          references: { schema: 'public', table: 'fsobjects', columns: ['digest'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Testcase',
        foreignKey: {
          name: 'Testcase_problemId_fkey',
          columns: ['problemId'],
          references: { schema: 'public', table: 'Problem', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Testcase',
        foreignKey: {
          name: 'Testcase_inputDigest_fkey',
          columns: ['inputDigest'],
          references: { schema: 'public', table: 'fsobjects', columns: ['digest'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Testcase',
        foreignKey: {
          name: 'Testcase_outputDigest_fkey',
          columns: ['outputDigest'],
          references: { schema: 'public', table: 'fsobjects', columns: ['digest'] },
          onDelete: 'restrict',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
