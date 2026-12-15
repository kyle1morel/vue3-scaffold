import { z } from 'zod';

import '#src/schemas/openapi';
import { submissionModelSchema } from '#dbZod';

// The database stores a date, but the API sends it as midnight UTC.
export const submissionSchema = submissionModelSchema.extend({ startDate: z.date().nullable() }).openapi('Submission');

export const submissionPageSchema = z
  .object({
    items: z.array(submissionSchema),
    total: z.number().int()
  })
  .openapi('SubmissionPage');
