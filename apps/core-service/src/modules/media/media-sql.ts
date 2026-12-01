import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../db';
import { mediaAssets } from '../../db/schema';

type Writer = Pick<Database, 'select' | 'update'>;

export const photoColumns = {
  id: mediaAssets.id,
  key: mediaAssets.storageKey,
  width: mediaAssets.width,
  height: mediaAssets.height,
};

export function unreferenced(): SQL {
  return sql`not exists (select 1 from core.workout_media wm where wm.media_id = "media_assets"."id")
    and not exists (select 1 from core.post_media pm where pm.media_id = "media_assets"."id")`;
}

export async function claimPhotos(
  tx: Writer,
  ownerId: string,
  ids: readonly string[],
): Promise<boolean> {
  if (ids.length === 0) {
    return true;
  }
  const claimable = and(
    inArray(mediaAssets.id, [...ids]),
    eq(mediaAssets.ownerId, ownerId),
    eq(mediaAssets.purpose, 'post_photo'),
    inArray(mediaAssets.status, ['ready', 'attached']),
  );
  const found = await tx
    .select({ id: mediaAssets.id })
    .from(mediaAssets)
    .where(claimable)
    .orderBy(mediaAssets.id)
    .for('update');
  if (found.length !== ids.length) {
    return false;
  }
  await tx.update(mediaAssets).set({ status: 'attached' }).where(claimable);
  return true;
}
