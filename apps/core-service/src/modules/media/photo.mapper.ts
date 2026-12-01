import { Injectable } from '@nestjs/common';
import { groupBy } from '../../common';
import type { Photo, PhotoRow } from './photo.response';

@Injectable()
export class PhotoMapper {
  byParent(rows: readonly PhotoRow[]): Map<string, Photo[]> {
    return new Map(
      [...groupBy(rows, (row) => row.parentId)].map(([parentId, photos]) => [
        parentId,
        photos.map(({ id, key, width, height }) => ({
          id,
          key,
          width,
          height,
        })),
      ]),
    );
  }
}
