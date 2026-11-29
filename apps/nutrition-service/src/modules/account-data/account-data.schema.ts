import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { USER_ID_MAX_LENGTH } from './account-data.constants';

export const userIdParams = z
  .object({ userId: z.string().min(1).max(USER_ID_MAX_LENGTH) })
  .meta({ id: 'AccountDataUserParams' });

export class UserIdParamsDto extends createZodDto(userIdParams) {}
