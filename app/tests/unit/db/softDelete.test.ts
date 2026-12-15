import { Prisma } from '#prismaClient';
import { isSoftDeleteModel, softDeleteModels } from '#src/db/softDelete';

// Listing a model changes how its rows are deleted and read, so a change to the list must change this test too.
const SOFT_DELETED_MODELS: Prisma.ModelName[] = [Prisma.ModelName.submission];

// Naming convention: `{Model[0].toUpperCase()}{model.slice(1)}ScalarFieldEnum` (Prisma's generated export name).
const scalarFieldEnums = Prisma as unknown as Record<string, Record<string, string> | undefined>;

describe('softDelete', () => {
  it('lists exactly the soft deleted models', () => {
    expect(softDeleteModels).toEqual(new Set(SOFT_DELETED_MODELS));
  });

  it.each(Object.values(Prisma.ModelName))('says whether %s is soft deleted', (modelName) => {
    expect(isSoftDeleteModel(modelName)).toBe(SOFT_DELETED_MODELS.includes(modelName));
  });

  it('does not soft delete a name that is not a model', () => {
    expect(isSoftDeleteModel('not_a_model')).toBe(false);
  });

  it.each(SOFT_DELETED_MODELS)('soft deletes %s, which has the deletedAt column', (modelName) => {
    const fieldEnum = scalarFieldEnums[`${modelName[0].toUpperCase()}${modelName.slice(1)}ScalarFieldEnum`];

    expect(fieldEnum).toHaveProperty('deletedAt');
  });
});
