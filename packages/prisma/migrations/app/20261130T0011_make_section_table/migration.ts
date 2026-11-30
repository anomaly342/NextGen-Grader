#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/a79dd73e14ddaf5336955456ec7afd6b3b778bdfa59112abb7908e17b466c7e7/contract';
import endContract from '../../snapshots/a79dd73e14ddaf5336955456ec7afd6b3b778bdfa59112abb7908e17b466c7e7/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/c915400d28cc4c8f061df8c79ec9958eea8142df6bf7caa1d940197fe52edff0/contract';
import startContract from '../../snapshots/c915400d28cc4c8f061df8c79ec9958eea8142df6bf7caa1d940197fe52edff0/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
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
        table: 'Section',
        columns: [
          col('classroomId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('joinCode', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('joiningOpen', 'bool', {
            notNull: true,
            default: lit(true),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('number', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Section',
        constraint: 'Section_joinCode_key',
        columns: ['joinCode'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Section',
        constraint: 'Section_classroomId_number_key',
        columns: ['classroomId', 'number'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Section',
        index: 'Section_classroomId_idx_e4a392d3',
        columns: ['classroomId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Section',
        foreignKey: {
          name: 'Section_classroomId_fkey',
          columns: ['classroomId'],
          references: { schema: 'public', table: 'Classroom', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
