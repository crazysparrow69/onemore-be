import type { MediaPurpose } from '../../db/schema/media';
import { UNSAFE_CHARACTERS } from './media.constants';

export function storageKeyOf(input: {
  folder: string;
  userId: string;
  purpose: MediaPurpose;
  id: string;
}): string {
  const user = input.userId.replace(UNSAFE_CHARACTERS, '_');
  return `${input.folder}/u/${user}/${input.purpose}/${input.id}`;
}
