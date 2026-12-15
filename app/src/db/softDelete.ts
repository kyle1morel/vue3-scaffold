import type { TableName } from './database.ts';

// Every table has deleted_at and deleted_by, so audit columns type the same everywhere. Only the tables listed here
// use them: the filterDeleted plugin hides their deleted rows, and WritableRepository soft deletes them.
export const softDeleteTables: ReadonlySet<TableName> = new Set<TableName>(['submission']);

/**
 * Whether a table is soft deleted.
 * @param table - The table name as Kysely types it, in camel case.
 * @returns `true` if the table's rows are soft deleted.
 */
export const isSoftDeleteTable = (table: string): boolean => softDeleteTables.has(table as TableName);
