import { mockReset } from 'vitest-mock-extended';

import { TEST_SUBMISSION_1 } from '#tests/unit/data/index';
import { compileBuild } from '#tests/helpers/compile';
import { mockRepos } from '#tests/__mocks__/unitOfWorkMock';
import { unitOfWork } from '#src/db/unitOfWork';
import {
  createSubmissionService,
  deleteSubmissionService,
  getSubmissionService,
  listSubmissionsService
} from '#src/services/submission';

import type { Build, Row } from '#src/repositories/index';
import type { CreateSubmissionRequest } from '#types';

// The database stores the start date as a date, which the API returns as midnight UTC
const STORED_SUBMISSION_1 = { ...TEST_SUBMISSION_1, startDate: '2026-01-15' } as Row<'submission'>;

// Compiles the query a service passed to a submission repository read
const compiled = (read: { mock: { calls: unknown[][] } }, call = 0) =>
  compileBuild('submission', read.mock.calls[call]?.[0] as Build<'submission', unknown>);

describe('submission service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReset(mockRepos);
  });

  describe('createSubmissionService', () => {
    const request: CreateSubmissionRequest = {
      firstName: 'Jane',
      email: 'jane.doe@example.com',
      province: 'BC',
      contactMethod: 'email',
      startDate: '2026-01-15'
    };

    it('creates the submission with a new id and returns it', async () => {
      mockRepos.submission.create.mockResolvedValue(STORED_SUBMISSION_1);

      const result = await createSubmissionService(request);

      expect(mockRepos.submission.create).toHaveBeenCalledTimes(1);
      expect(mockRepos.submission.create).toHaveBeenCalledWith({
        ...request,
        id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        startDate: '2026-01-15'
      });
      expect(result).toEqual(TEST_SUBMISSION_1);
    });

    it('saves a missing start date as null and returns it as null', async () => {
      mockRepos.submission.create.mockResolvedValue({ ...STORED_SUBMISSION_1, startDate: null });

      const result = await createSubmissionService({ ...request, startDate: undefined });

      expect(mockRepos.submission.create).toHaveBeenCalledTimes(1);
      expect(mockRepos.submission.create).toHaveBeenCalledWith(expect.objectContaining({ startDate: null }));
      expect(result.startDate).toBeNull();
    });
  });

  describe('deleteSubmissionService', () => {
    it('deletes the submission with the id', async () => {
      mockRepos.submission.delete.mockResolvedValue(STORED_SUBMISSION_1);

      await deleteSubmissionService(TEST_SUBMISSION_1.id);

      expect(mockRepos.submission.delete).toHaveBeenCalledTimes(1);
      expect(mockRepos.submission.delete).toHaveBeenCalledWith({ id: TEST_SUBMISSION_1.id });
    });

    it('propagates the not found error', async () => {
      const error = new Error('not found');
      mockRepos.submission.delete.mockRejectedValue(error);

      await expect(deleteSubmissionService('missing-id')).rejects.toThrow(error);
    });
  });

  describe('getSubmissionService', () => {
    it('returns the submission with the id', async () => {
      mockRepos.submission.findUniqueOrThrow.mockResolvedValue(STORED_SUBMISSION_1);

      const result = await getSubmissionService(TEST_SUBMISSION_1.id);

      expect(mockRepos.submission.findUniqueOrThrow).toHaveBeenCalledTimes(1);
      expect(mockRepos.submission.findUniqueOrThrow).toHaveBeenCalledWith({ id: TEST_SUBMISSION_1.id });
      expect(result).toEqual(TEST_SUBMISSION_1);
    });

    it('propagates the not found error', async () => {
      const error = new Error('not found');
      mockRepos.submission.findUniqueOrThrow.mockRejectedValue(error);

      await expect(getSubmissionService('missing-id')).rejects.toThrow(error);
    });

    it('reads without a transaction', async () => {
      mockRepos.submission.findUniqueOrThrow.mockResolvedValue(STORED_SUBMISSION_1);

      await getSubmissionService(TEST_SUBMISSION_1.id);

      expect(unitOfWork.read).toHaveBeenCalledTimes(1);
      expect(unitOfWork.read).toHaveBeenCalledWith(expect.any(Function));
      expect(unitOfWork.execute).toHaveBeenCalledTimes(0);
    });
  });

  describe('listSubmissionsService', () => {
    it('reads without a transaction', async () => {
      mockRepos.submission.findMany.mockResolvedValue([]);
      mockRepos.submission.count.mockResolvedValue(0);

      await listSubmissionsService({ page: 1, pageSize: 10 });

      expect(unitOfWork.read).toHaveBeenCalledTimes(1);
      expect(unitOfWork.read).toHaveBeenCalledWith(expect.any(Function));
      expect(unitOfWork.execute).toHaveBeenCalledTimes(0);
    });

    it('returns the requested page newest first with the total', async () => {
      mockRepos.submission.findMany.mockResolvedValue([STORED_SUBMISSION_1]);
      mockRepos.submission.count.mockResolvedValue(21);

      const result = await listSubmissionsService({ page: 3, pageSize: 10 });

      expect(mockRepos.submission.findMany).toHaveBeenCalledTimes(1);
      expect(compiled(mockRepos.submission.findMany)).toEqual({
        sql:
          'select * from "app"."submission" where "app"."submission"."deleted_at" is null ' +
          'order by "created_at" desc, "id" limit $1 offset $2',
        parameters: [10, 20]
      });
      expect(mockRepos.submission.count).toHaveBeenCalledTimes(1);
      expect(compiled(mockRepos.submission.count).sql).toBe(
        'select * from "app"."submission" where "app"."submission"."deleted_at" is null'
      );
      expect(result).toEqual({ items: [TEST_SUBMISSION_1], total: 21 });
    });

    it('sorts by the requested field, ascending unless told otherwise', async () => {
      mockRepos.submission.findMany.mockResolvedValue([]);

      await listSubmissionsService({ page: 1, pageSize: 10, sortField: 'firstName' });

      expect(compiled(mockRepos.submission.findMany).sql).toContain('order by "first_name" asc, "id" limit');
    });

    it('counts and returns only submissions whose first name, email or city contains the search', async () => {
      mockRepos.submission.findMany.mockResolvedValue([]);
      mockRepos.submission.count.mockResolvedValue(0);

      await listSubmissionsService({ page: 1, pageSize: 10, search: 'vic' });

      const where = 'where (("first_name" ilike $1 or "email" ilike $2 or "city" ilike $3))';
      expect(compiled(mockRepos.submission.findMany).sql).toContain(where);
      expect(compiled(mockRepos.submission.findMany).parameters.slice(0, 3)).toEqual(['%vic%', '%vic%', '%vic%']);
      expect(compiled(mockRepos.submission.count)).toEqual({
        sql: `select * from "app"."submission" ${where} and "app"."submission"."deleted_at" is null`,
        parameters: ['%vic%', '%vic%', '%vic%']
      });
    });

    it('searches for wildcard characters as text', async () => {
      mockRepos.submission.findMany.mockResolvedValue([]);
      mockRepos.submission.count.mockResolvedValue(0);

      await listSubmissionsService({ page: 1, pageSize: 10, search: 'jane_doe' });

      const pattern = String.raw`%jane\_doe%`;
      expect(compiled(mockRepos.submission.findMany).parameters.slice(0, 3)).toEqual([pattern, pattern, pattern]);
      expect(compiled(mockRepos.submission.count).parameters).toEqual([pattern, pattern, pattern]);
    });

    it('puts empty values last when sorting by a field that can be empty', async () => {
      mockRepos.submission.findMany.mockResolvedValue([]);

      await listSubmissionsService({ page: 1, pageSize: 10, sortField: 'city', sortOrder: 'desc' });

      expect(compiled(mockRepos.submission.findMany).sql).toContain('order by "city" desc nulls last, "id" limit');
    });
  });
});
