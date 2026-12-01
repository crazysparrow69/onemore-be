import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { MEDIA_PURPOSES } from '../../db/schema';
import { createIdParamsDto } from '../../common';
import { MAX_ATTACHED_PHOTOS, MAX_PHOTO_SIDE_PX } from './media.constants';

const photoSide = z.number().int().positive().max(MAX_PHOTO_SIDE_PX);

export const createUploadSchema = z
  .strictObject({ purpose: z.enum(MEDIA_PURPOSES) })
  .meta({ id: 'CreateMediaUpload' });

export const completeUploadSchema = z
  .strictObject({
    version: z.number().int().positive(),
    signature: z.string().min(1).max(200),
    width: photoSide.optional(),
    height: photoSide.optional(),
  })
  .meta({ id: 'CompleteMediaUpload' });

export const photoIdsSchema = z
  .array(z.uuid())
  .max(MAX_ATTACHED_PHOTOS)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'must not repeat a photo',
  });

export class CreateUploadDto extends createZodDto(createUploadSchema) {}

export class CompleteUploadDto extends createZodDto(completeUploadSchema) {}

export class MediaIdParamsDto extends createIdParamsDto('MediaIdParams') {}

export type CompleteUpload = z.output<typeof completeUploadSchema>;
