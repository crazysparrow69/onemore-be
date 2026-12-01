import { z } from 'zod';

export const photoSchema = z
  .object({
    id: z.uuid(),
    key: z.string(),
    width: z.number().int().nullable(),
    height: z.number().int().nullable(),
  })
  .meta({ id: 'Photo' });

export type Photo = z.infer<typeof photoSchema>;

export type PhotoRow = Photo & { parentId: string };
