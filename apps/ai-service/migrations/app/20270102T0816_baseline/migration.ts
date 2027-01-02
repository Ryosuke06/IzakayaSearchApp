#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/f20bac5666f67dd9cf58f7a0375310dc04af252be106d5fa28ca9f66274889f6/contract';
import endContract from '../../snapshots/f20bac5666f67dd9cf58f7a0375310dc04af252be106d5fa28ca9f66274889f6/contract.json' with { type: 'json' };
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

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'PlaceAPIResult',
        columns: [
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('placeId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('userRequestId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'UserRequest',
        columns: [
          col('allYouCanDrink', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('area', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('beerRequest', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('budget', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('moodTags', 'text[]', {
            notNull: true,
            codecRef: { codecId: 'pg/text@1', many: true },
          }),
          col('people', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('preferences', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'UserRequest_moodTags_elem_not_null_c4748ef4',
            sql`array_position("moodTags", NULL) IS NULL`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'PlaceAPIResult',
        constraint: 'PlaceAPIResult_userRequestId_placeId_key',
        columns: ['userRequestId', 'placeId'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'PlaceAPIResult',
        index: 'PlaceAPIResult_userRequestId_idx_6f938430',
        columns: ['userRequestId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'PlaceAPIResult',
        foreignKey: {
          name: 'PlaceAPIResult_userRequestId_fkey',
          columns: ['userRequestId'],
          references: { schema: 'public', table: 'UserRequest', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
