import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { CODE_PATTERN } from './account-deletion.constants';

export const deleteAccountSchema = z
  .object({
    code: z.string().regex(CODE_PATTERN, 'must be 6 digits'),
  })
  .meta({ id: 'DeleteAccountRequest' });

export type DeleteAccount = z.infer<typeof deleteAccountSchema>;

export class DeleteAccountDto extends createZodDto(deleteAccountSchema) {}
