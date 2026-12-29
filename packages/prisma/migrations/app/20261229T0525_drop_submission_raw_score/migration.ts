#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/9213180f5d202e1674f0a1b6d141e2a8c4b47f897e4dd98c87f0ca6be646210e/contract';
import startContract from '../../snapshots/9213180f5d202e1674f0a1b6d141e2a8c4b47f897e4dd98c87f0ca6be646210e/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/b42fa3d1ee3e855afed4f591d28db7c6a99de79dea87fed5bb1ef48c03561313/contract';
import endContract from '../../snapshots/b42fa3d1ee3e855afed4f591d28db7c6a99de79dea87fed5bb1ef48c03561313/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [this.dropColumn({ schema: 'public', table: 'Submission', column: 'rawScore' })];
  }
}

MigrationCLI.run(import.meta.url, M);
