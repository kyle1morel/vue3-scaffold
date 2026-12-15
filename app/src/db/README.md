# Vue 3 Scaffold Database

## Directory Structure

```txt
db/                       - Database Root
├── generated/            - Table types, unique keys and Zod schemas, generated from the database. Committed
├── generators/           - Generates them
├── migrations/           - Database migration files, run by ../../migrate.ts
├── plugins/              - Kysely plugins
├── seeds/                - Local development data, run with `npm run seed`
└── utils/                - Utility functions, including transaction deadlines
    └── migrations/       - Helper functions for migrations
client.ts                 - Builds a Kysely client with the app's plugins, without connecting
database.ts               - The app's connection pool and client, and database health checks
dialect.ts                - The Postgres dialect, which refuses queries once a transaction starts to roll back
errors.ts                 - Database error helpers
softDelete.ts             - The tables that are soft deleted
unitOfWork.ts             - Repository provider for transactions and transaction-free reads
url.ts                    - Builds the Postgres connection string from the SERVER_DB_* variables
```

## Schemas

Nothing lives in the `public` schema.

- `app` - application tables, their functions, and the `kysely_migration` tables. The migrator creates it before running
  the first migration, so `migrate` works against an empty database.
- `audit` - `logged_actions` and the trigger function that records updates/deletes to audited tables.

New tables go in `app`: use `db.schema.withSchema('app')` in migrations. The client already queries `app`.

## Soft Delete

Every table has `deleted_at` and `deleted_by`, so audit columns type the same everywhere. Only the tables listed in
`softDelete.ts` are soft deleted: the `filterDeleted` plugin hides their deleted rows, and repository deletes set the
columns instead of removing the row.

The plugin filters every level of a query, including joins, subqueries and related rows. A live row whose parent is soft
deleted therefore gets `null` for it, or is dropped by an inner join. Whether to allow that, or to cascade or block the
parent's delete, is for each application to decide. Raw SQL isn't filtered.

## Queries

Repositories take a function that narrows a query, as in `user.findMany((users) => users.where('active', '=', true))`.
Kysely has no relations, so select related rows with `jsonArrayFrom` and `jsonObjectFrom` from
`kysely/helpers/postgres`. They travel as JSON, so watch for two things:

- Their timestamps are strings, not `Date` objects, and the types say so.
- `CamelCasePlugin` renames every nested key, which would include the keys of data stored in a `json` column. Decide how to
  handle that before adding one.

`date` columns are read and written as `YYYY-MM-DD` strings.

## Workflow

1. Create a migration with `npm run migrate:make -- <name>`
2. Apply it with `npm run migrate:latest`, and commit what it changes in `generated/`

`migrate:latest`, `migrate:up` and `migrate:down` then run `npm run db:generate`, which updates `generated/` to match the
database. `migrate:up` / `migrate:down` step one migration, `migrate:rollback` reverts all of them (without generating,
as there are no tables left), and `migrate:list` shows what has run. Each run executes in a single transaction, so a
failing migration leaves the database unchanged.

`npm run seed` loads demo submissions. Their ids are fixed, so it's safe to run again.
