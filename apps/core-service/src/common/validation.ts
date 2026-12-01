import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { limitParam } from './cursor';
import { MAX_NOTES_LENGTH, CONTROL_CHARACTER } from './common.constants';

export function cleanText({ min, max }: { min?: number; max: number }) {
  const trimmed = z.string().trim();
  return (min === undefined ? trimmed : trimmed.min(min))
    .max(max)
    .refine((value) => !CONTROL_CHARACTER.test(value), {
      message: 'must not contain control characters',
    })
    .transform((value) => value.replace(/\s+/g, ' '));
}

export function emptyToNull(value: string | null): string | null {
  return value === null || value.length === 0 ? null : value;
}

export function multilineText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .refine((value) => !CONTROL_CHARACTER.test(value), {
      message: 'must not contain control characters',
    })
    .nullable()
    .default(null)
    .transform(emptyToNull);
}

export const optionalNotes = multilineText(MAX_NOTES_LENGTH);

export const ianaTimeZone = z
  .string()
  .min(1)
  .max(100)
  .refine(
    (value) => {
      try {
        Intl.DateTimeFormat(undefined, { timeZone: value });
        return true;
      } catch {
        return false;
      }
    },
    { message: 'must be a valid IANA time zone' },
  );

export const instant = z.iso.datetime({ offset: true });

export function idParams(name: string) {
  return z.object({ id: z.uuid() }).meta({ id: name });
}

export function createIdParamsDto(name: string) {
  return createZodDto(idParams(name));
}

export function paginationShape(options: {
  defaultLimit: number;
  maxLimit: number;
}) {
  return {
    offset: z.coerce.number().int().min(0).default(0),
    limit: limitParam(options),
  };
}

export function commaList<T extends z.ZodType<unknown, string>>(
  item: T,
  options: { min?: number; max: number },
) {
  const list = z.array(item);
  return z
    .string()
    .transform((value) => [
      ...new Set(value.split(',').filter((part) => part.length > 0)),
    ])
    .pipe(
      (options.min === undefined ? list : list.min(options.min)).max(
        options.max,
      ),
    );
}
