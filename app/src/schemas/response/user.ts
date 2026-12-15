import '#src/schemas/openapi';
import { userModelSchema } from '#dbZod';

export const userSchema = userModelSchema.openapi('User');
