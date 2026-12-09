import type { ApiOperation, ApiPath, RequestArgs, RequestBody, ResponseBody, Schema, SuccessBody } from '@/types';

// Mocks

// Fixtures

type GetSubmissionArgs = RequestArgs<ApiOperation<'get', '/submission/{submissionId}'>>;
type CreateSubmissionArgs = RequestArgs<ApiOperation<'post', '/submission'>>;

// Mount

// Tests

// Type-level assertions, enforced by the typecheck that runs before tests
describe('ResponseBody', () => {
  it('gives the 200 response body', () => {
    expectTypeOf<ResponseBody<'searchUsers'>>().toEqualTypeOf<Schema<'User'>[]>();
  });

  it('gives undefined for an operation that only returns 204', () => {
    expectTypeOf<ResponseBody<'deleteSubmission'>>().toEqualTypeOf<undefined>();
  });
});

describe('SuccessBody', () => {
  it('gives the 201 response body of the operation at a path', () => {
    expectTypeOf<SuccessBody<ApiOperation<'post', '/submission'>>>().toEqualTypeOf<Schema<'Submission'>>();
  });
});

describe('ApiPath', () => {
  it('includes only the paths that declare the method', () => {
    expectTypeOf<'/user/me'>().toExtend<ApiPath<'get'>>();
    expectTypeOf<'/user/search'>().not.toExtend<ApiPath<'get'>>();
    expectTypeOf<'/user/search'>().toExtend<ApiPath<'post'>>();
  });
});

describe('RequestArgs', () => {
  it('requires the path parameters', () => {
    expectTypeOf<GetSubmissionArgs['path']>().toEqualTypeOf<{ submissionId: string }>();
    expectTypeOf<{ path: { submissionId: string } }>().toExtend<GetSubmissionArgs>();
    expectTypeOf<{ signal: AbortSignal }>().not.toExtend<GetSubmissionArgs>();
  });

  it('forbids a body when the operation has none', () => {
    expectTypeOf<GetSubmissionArgs['body']>().toEqualTypeOf<undefined>();
  });

  it('types the body from the operation', () => {
    expectTypeOf<NonNullable<CreateSubmissionArgs['body']>>().toEqualTypeOf<RequestBody<'createSubmission'>>();
  });
});
