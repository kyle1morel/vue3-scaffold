/**
 * AUTO-GENERATED FILE - DO NOT EDIT
 * @see app/src/db/generators/typesGenerator.ts
 *
 * Regenerate with `npm run db:generate`, which needs a migrated database.
 */

import type { Selectable } from 'kysely';
import type { ColumnType } from 'kysely';

export type Category = 'feedback' | 'question' | 'request';

export type ContactMethod = 'email' | 'phone';

export type Generated<T> =
  T extends ColumnType<infer S, infer I, infer U> ? ColumnType<S, I | undefined, U> : ColumnType<T, T | undefined, T>;

export type Province = 'AB' | 'BC' | 'SK';

export type Timestamp = ColumnType<Date, Date | string, Date | string>;

export interface IdentityProvider {
  active: Generated<boolean>;
  createdAt: Generated<Timestamp | null>;
  createdBy: Generated<string | null>;
  deletedAt: Timestamp | null;
  deletedBy: string | null;
  idp: string;
  updatedAt: Timestamp | null;
  updatedBy: string | null;
}

export interface Submission {
  category: Category | null;
  city: string | null;
  comments: string | null;
  contactMethod: ContactMethod;
  createdAt: Generated<Timestamp | null>;
  createdBy: Generated<string | null>;
  deletedAt: Timestamp | null;
  deletedBy: string | null;
  email: string;
  firstName: string;
  id: string;
  phone: string | null;
  province: Province;
  quantity: number | null;
  startDate: string | null;
  updatedAt: Timestamp | null;
  updatedBy: string | null;
}

export interface User {
  active: Generated<boolean>;
  bceidBusinessName: string | null;
  createdAt: Generated<Timestamp | null>;
  createdBy: Generated<string | null>;
  deletedAt: Timestamp | null;
  deletedBy: string | null;
  email: string | null;
  firstName: string | null;
  fullName: string | null;
  id: string;
  idp: string | null;
  lastName: string | null;
  sub: string;
  updatedAt: Timestamp | null;
  updatedBy: string | null;
}

export interface DB {
  identityProvider: IdentityProvider;
  submission: Submission;
  user: User;
}

/** The columns of a table's primary key, or of one of its unique constraints. */
export interface UniqueKeys {
  identityProvider: Pick<Selectable<DB['identityProvider']>, 'idp'>;
  submission: Pick<Selectable<DB['submission']>, 'id'>;
  user: Pick<Selectable<DB['user']>, 'id'> | Pick<Selectable<DB['user']>, 'sub'>;
}
