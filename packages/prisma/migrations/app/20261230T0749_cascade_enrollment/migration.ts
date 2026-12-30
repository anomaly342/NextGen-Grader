#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/32899b29a37ae2780c072e8bd9062581a11764dd2d79f237c1fe181f1071670e/contract';
import endContract from '../../snapshots/32899b29a37ae2780c072e8bd9062581a11764dd2d79f237c1fe181f1071670e/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/b42fa3d1ee3e855afed4f591d28db7c6a99de79dea87fed5bb1ef48c03561313/contract';
import startContract from '../../snapshots/b42fa3d1ee3e855afed4f591d28db7c6a99de79dea87fed5bb1ef48c03561313/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropConstraint({
        schema: 'public',
        table: 'Enrollment',
        constraint: 'Enrollment_classroomId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Enrollment',
        constraint: 'Enrollment_sectionId_classroomId_fkey',
        kind: 'foreignKey',
      }),
      this.dropConstraint({
        schema: 'public',
        table: 'Enrollment',
        constraint: 'Enrollment_userId_fkey',
        kind: 'foreignKey',
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Enrollment',
        foreignKey: {
          name: 'Enrollment_classroomId_fkey',
          columns: ['classroomId'],
          references: { schema: 'public', table: 'Classroom', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Enrollment',
        foreignKey: {
          name: 'Enrollment_sectionId_classroomId_fkey',
          columns: ['sectionId', 'classroomId'],
          references: { schema: 'public', table: 'Section', columns: ['id', 'classroomId'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Enrollment',
        foreignKey: {
          name: 'Enrollment_userId_fkey',
          columns: ['userId'],
          references: { schema: 'public', table: 'User', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
