import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { LOCALES } from '../../db/schema/locales';

export const mailLocaleSchema = z
  .strictObject({
    email: z
      .email()
      .max(320)
      .transform((value) => value.toLowerCase()),
    language: z.enum(LOCALES),
  })
  .meta({ id: 'MailLocaleInput' });

export class MailLocaleDto extends createZodDto(mailLocaleSchema) {}

export type MailLocaleInput = z.infer<typeof mailLocaleSchema>;
