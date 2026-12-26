#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/5aa337d6909cde16ae5414143af05b908fb4348d772eb4e075cf2a979de33bc5/contract';
import startContract from '../../snapshots/5aa337d6909cde16ae5414143af05b908fb4348d772eb4e075cf2a979de33bc5/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/c915400d28cc4c8f061df8c79ec9958eea8142df6bf7caa1d940197fe52edff0/contract';
import endContract from '../../snapshots/c915400d28cc4c8f061df8c79ec9958eea8142df6bf7caa1d940197fe52edff0/contract.json' with { type: 'json' };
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
        table: 'Classroom',
        columns: [
          col('academicYear', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('closedAt', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('courseCode', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('createdById', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('description', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('gradingMode', 'text', {
            notNull: true,
            default: lit('ALL_MANDATORY'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('language', 'text', {
            notNull: true,
            default: lit('CPP17'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('mandatoryPoints', 'int4', {
            notNull: true,
            default: lit(15),
            codecRef: { codecId: 'pg/int4@1' },
          }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('optionalPoints', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('optionalTarget', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
          col('ownerId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('semester', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'Classroom_gradingMode_check_37ad2211',
            sql`"gradingMode" IN ('ALL_MANDATORY', 'MANDATORY_AND_OPTIONAL', 'MANDATORY_AND_BONUS')`,
          ),
          checkExpression(
            'Classroom_language_check_80afbf67',
            sql`"language" IN ('C11', 'CPP17', 'JAVA', 'PYTHON3')`,
          ),
          checkExpression(
            'Classroom_semester_check_e3c603ad',
            sql`"semester" IN ('FIRST', 'SECOND', 'SUMMER')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'ClassroomTeacher',
        columns: [
          col('classroomId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'ClassroomTeacher',
        constraint: 'ClassroomTeacher_classroomId_userId_key',
        columns: ['classroomId', 'userId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Classroom',
        index: 'Classroom_createdById_idx_8bf640ed',
        columns: ['createdById'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Classroom',
        index: 'Classroom_ownerId_idx_e2d0c1ef',
        columns: ['ownerId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ClassroomTeacher',
        index: 'ClassroomTeacher_classroomId_idx_e4a392d3',
        columns: ['classroomId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'ClassroomTeacher',
        index: 'ClassroomTeacher_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Classroom',
        foreignKey: {
          name: 'Classroom_ownerId_fkey',
          columns: ['ownerId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Classroom',
        foreignKey: {
          name: 'Classroom_createdById_fkey',
          columns: ['createdById'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ClassroomTeacher',
        foreignKey: {
          name: 'ClassroomTeacher_classroomId_fkey',
          columns: ['classroomId'],
          references: { schema: 'public', table: 'Classroom', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'ClassroomTeacher',
        foreignKey: {
          name: 'ClassroomTeacher_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
