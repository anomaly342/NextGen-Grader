#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/6e608f6d45fdc970aa03974ab8e7756cd0fee169132a33a2e9b042f885950e3a/contract';
import endContract from '../../snapshots/6e608f6d45fdc970aa03974ab8e7756cd0fee169132a33a2e9b042f885950e3a/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/a79dd73e14ddaf5336955456ec7afd6b3b778bdfa59112abb7908e17b466c7e7/contract';
import startContract from '../../snapshots/a79dd73e14ddaf5336955456ec7afd6b3b778bdfa59112abb7908e17b466c7e7/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'SectionTeacher',
        columns: [
          col('classroomTeacherId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('sectionId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'SectionTeacher',
        constraint: 'SectionTeacher_sectionId_classroomTeacherId_key',
        columns: ['sectionId', 'classroomTeacherId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SectionTeacher',
        index: 'SectionTeacher_classroomTeacherId_idx_e5428bf2',
        columns: ['classroomTeacherId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'SectionTeacher',
        index: 'SectionTeacher_sectionId_idx_5d1ea56b',
        columns: ['sectionId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SectionTeacher',
        foreignKey: {
          name: 'SectionTeacher_sectionId_fkey',
          columns: ['sectionId'],
          references: { schema: 'public', table: 'Section', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'SectionTeacher',
        foreignKey: {
          name: 'SectionTeacher_classroomTeacherId_fkey',
          columns: ['classroomTeacherId'],
          references: { schema: 'public', table: 'ClassroomTeacher', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
