import { Injectable } from '@nestjs/common';
import type { MediaAsset } from './media.response';
import type { MediaRecord } from './media.repository';

@Injectable()
export class MediaMapper {
  toAsset(row: MediaRecord): MediaAsset {
    return { id: row.id, purpose: row.purpose, key: row.storageKey };
  }
}
