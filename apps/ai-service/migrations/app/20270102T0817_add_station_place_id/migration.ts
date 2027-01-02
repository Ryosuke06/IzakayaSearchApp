#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/10e3eb723dd070c0d8b176f59d8987a3c1d32f32d933a650e4d89e19884d67cb/contract';
import endContract from '../../snapshots/10e3eb723dd070c0d8b176f59d8987a3c1d32f32d933a650e4d89e19884d67cb/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/f20bac5666f67dd9cf58f7a0375310dc04af252be106d5fa28ca9f66274889f6/contract';
import startContract from '../../snapshots/f20bac5666f67dd9cf58f7a0375310dc04af252be106d5fa28ca9f66274889f6/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, sql } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumnWithTemporaryDefault({
        schema: 'public',
        table: 'UserRequest',
        column: 'stationPlaceId',
        type: 'text',
        temporaryDefault: sql`''`,
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
