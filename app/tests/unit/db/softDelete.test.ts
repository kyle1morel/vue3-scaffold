import * as schemas from '#dbZod';
import { isSoftDeleteTable, softDeleteTables } from '#src/db/softDelete';

import type { TableName } from '#src/db/client';

// Listing a table changes how its rows are deleted and read, so a change to the list must change this test too.
const SOFT_DELETED_TABLES: TableName[] = ['submission'];

// The generated Zod schemas have one entry per table, named `{table}ModelSchema`
const columns = Object.fromEntries(
  Object.entries(schemas).map(([name, schema]) => [name.replace(/ModelSchema$/, ''), Object.keys(schema.shape)])
);

describe('softDelete', () => {
  it('lists exactly the soft deleted tables', () => {
    expect(softDeleteTables).toEqual(new Set(SOFT_DELETED_TABLES));
  });

  it.each(Object.keys(columns))('says whether %s is soft deleted', (table) => {
    expect(isSoftDeleteTable(table)).toBe(SOFT_DELETED_TABLES.includes(table as TableName));
  });

  it('does not soft delete a name that is not a table', () => {
    expect(isSoftDeleteTable('notATable')).toBe(false);
  });

  it.each(SOFT_DELETED_TABLES)('soft deletes %s, which has the soft delete columns', (table) => {
    expect(columns[table]).toEqual(expect.arrayContaining(['deletedAt', 'deletedBy']));
  });
});
