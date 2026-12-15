/**
 * AUTO-GENERATED FILE - DO NOT EDIT
 * @see app/src/db/generators/typesGenerator.ts
 *
 * Regenerate with `npm run db:generate`, which needs a migrated database.
 */

import { z } from 'zod';

export const identityProviderModelSchema = z
  .object({
    idp: z.string(),
    active: z.boolean(),
    createdBy: z.string().nullable(),
    createdAt: z.date().nullable(),
    updatedBy: z.string().nullable(),
    updatedAt: z.date().nullable(),
    deletedBy: z.string().nullable(),
    deletedAt: z.date().nullable()
  })
  .strict();

export const submissionModelSchema = z
  .object({
    id: z.string(),
    firstName: z.string(),
    email: z.string(),
    phone: z.string().nullable(),
    province: z.enum(['AB', 'BC', 'SK']),
    contactMethod: z.enum(['email', 'phone']),
    startDate: z.iso.date().nullable(),
    quantity: z.number().int().nullable(),
    city: z.string().nullable(),
    category: z.enum(['feedback', 'question', 'request']).nullable(),
    comments: z.string().nullable(),
    createdBy: z.string().nullable(),
    createdAt: z.date().nullable(),
    updatedBy: z.string().nullable(),
    updatedAt: z.date().nullable(),
    deletedBy: z.string().nullable(),
    deletedAt: z.date().nullable()
  })
  .strict();

export const userModelSchema = z
  .object({
    id: z.string(),
    idp: z.string().nullable(),
    sub: z.string(),
    email: z.string().nullable(),
    firstName: z.string().nullable(),
    fullName: z.string().nullable(),
    lastName: z.string().nullable(),
    bceidBusinessName: z.string().nullable(),
    active: z.boolean(),
    createdBy: z.string().nullable(),
    createdAt: z.date().nullable(),
    updatedBy: z.string().nullable(),
    updatedAt: z.date().nullable(),
    deletedBy: z.string().nullable(),
    deletedAt: z.date().nullable()
  })
  .strict();
