#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/6e608f6d45fdc970aa03974ab8e7756cd0fee169132a33a2e9b042f885950e3a/contract';
import startContract from '../../snapshots/6e608f6d45fdc970aa03974ab8e7756cd0fee169132a33a2e9b042f885950e3a/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/7d8c9c8587984dbab2660832e886c2d08e836afcb48783ee97080ec715869e03/contract';
import endContract from '../../snapshots/7d8c9c8587984dbab2660832e886c2d08e836afcb48783ee97080ec715869e03/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, fn, primaryKey, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'Enrollment',
        columns: [
          col('classroomId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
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
          col('userId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Enrollment',
        constraint: 'Enrollment_classroomId_userId_key',
        columns: ['classroomId', 'userId'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Section',
        constraint: 'Section_id_classroomId_key',
        columns: ['id', 'classroomId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Enrollment',
        index: 'Enrollment_classroomId_idx_e4a392d3',
        columns: ['classroomId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Enrollment',
        index: 'Enrollment_sectionId_classroomId_idx_dc39f82a',
        columns: ['sectionId', 'classroomId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Enrollment',
        index: 'Enrollment_userId_idx_a489d58a',
        columns: ['userId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Enrollment',
        foreignKey: {
          name: 'Enrollment_classroomId_fkey',
          columns: ['classroomId'],
          references: { schema: 'public', table: 'Classroom', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Enrollment',
        foreignKey: {
          name: 'Enrollment_sectionId_classroomId_fkey',
          columns: ['sectionId', 'classroomId'],
          references: { schema: 'public', table: 'Section', columns: ['id', 'classroomId'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Enrollment',
        foreignKey: {
          name: 'Enrollment_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
