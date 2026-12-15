import { randomUUID } from 'node:crypto';

import { unitOfWork } from '#src/db/unitOfWork';
import { containsPattern } from '#src/db/utils/containsPattern';

import type { Row, RowQuery } from '#src/repositories/index';
import type { CreateSubmissionRequest, ListSubmissionsQuery, Submission, SubmissionPage } from '#types';

// Sort fields that can be empty, which sort after every value either way
const NULLABLE_SORT_FIELDS = new Set(['city', 'createdAt', 'quantity']);

// The database stores the start date as a date, but the API sends it as midnight UTC
const toSubmission = (row: Row<'submission'>): Submission => ({
  ...row,
  startDate: row.startDate ? new Date(row.startDate) : null
});

/**
 * Saves a demo form submission.
 * @param data - The submitted form values.
 * @returns A Promise that resolves to the saved submission.
 */
export const createSubmissionService = async (data: CreateSubmissionRequest): Promise<Submission> => {
  return await unitOfWork.execute(async ({ submission }) =>
    toSubmission(await submission.create({ ...data, id: randomUUID(), startDate: data.startDate ?? null }))
  );
};

/**
 * Soft deletes a submission.
 * @param id - The submission id.
 * @returns A Promise that resolves once the submission is deleted.
 * @throws {@link NotFoundProblem} When no undeleted submission has the id.
 */
export const deleteSubmissionService = async (id: string): Promise<void> => {
  await unitOfWork.execute(async ({ submission }) => await submission.delete({ id }));
};

/**
 * Gets a submission by id.
 * @param id - The submission id.
 * @returns A Promise that resolves to the submission.
 * @throws {@link NotFoundProblem} When no undeleted submission has the id.
 */
export const getSubmissionService = async (id: string): Promise<Submission> => {
  return await unitOfWork.read(async ({ submission }) => toSubmission(await submission.findUniqueOrThrow({ id })));
};

/**
 * Gets one page of submissions, sorted by the given field or else newest first.
 * @param params - The paging, search and sort parameters.
 * @param params.page - The 1-based page number.
 * @param params.pageSize - The number of submissions per page.
 * @param params.search - Text the first name, email or city must contain, ignoring case.
 * @param params.sortField - The field to sort by.
 * @param params.sortOrder - The sort direction, ascending unless given.
 * @returns A Promise that resolves to the page of submissions and the total number of submissions.
 */
export const listSubmissionsService = async ({
  page,
  pageSize,
  search,
  sortField,
  sortOrder = 'asc'
}: ListSubmissionsQuery): Promise<SubmissionPage> => {
  const matches = (submissions: RowQuery<'submission'>) =>
    search
      ? submissions.where((eb) =>
          eb.or([
            eb('firstName', 'ilike', containsPattern(search)),
            eb('email', 'ilike', containsPattern(search)),
            eb('city', 'ilike', containsPattern(search))
          ])
        )
      : submissions;

  return await unitOfWork.read(async ({ submission }) => {
    const items = await submission.findMany((submissions) =>
      matches(submissions)
        .orderBy(sortField ?? 'createdAt', (order) => {
          const direction = (sortField ? sortOrder : 'desc') === 'asc' ? order.asc() : order.desc();
          return sortField && NULLABLE_SORT_FIELDS.has(sortField) ? direction.nullsLast() : direction;
        })
        // id breaks ties, so a row can't appear on two pages.
        .orderBy('id')
        .limit(pageSize)
        .offset((page - 1) * pageSize)
    );
    const total = await submission.count(matches);

    return { items: items.map(toSubmission), total };
  });
};
