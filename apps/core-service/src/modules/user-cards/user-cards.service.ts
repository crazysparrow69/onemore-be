import { Injectable } from '@nestjs/common';
import { encodeCursor, sliceCursorPage } from '../../common';
import type { Author, UserCard, UserCardPage } from './user-card.response';
import { UserCardMapper } from './user-card.mapper';
import { UserCardsRepository } from './user-cards.repository';

export type UserListRow = { userId: string; createdAt: Date };

@Injectable()
export class UserCardsService {
  constructor(
    private readonly cards: UserCardsRepository,
    private readonly mapper: UserCardMapper,
  ) {}

  async cardsOf(viewerId: string, ids: readonly string[]): Promise<UserCard[]> {
    const rows = await this.cards.byIds(viewerId, ids);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => {
      const row = byId.get(id);
      return row ? [this.mapper.toCard(viewerId, row)] : [];
    });
  }

  async pageOf(
    viewerId: string,
    rows: readonly UserListRow[],
    limit: number,
  ): Promise<UserCardPage> {
    const page = sliceCursorPage(rows, limit, (row) =>
      encodeCursor({ at: row.createdAt, id: row.userId }),
    );
    return {
      items: await this.cardsOf(
        viewerId,
        page.items.map((row) => row.userId),
      ),
      nextCursor: page.nextCursor,
    };
  }

  async authorsOf(
    viewerId: string,
    ids: readonly string[],
  ): Promise<Map<string, Author>> {
    const rows = await this.cards.byIds(viewerId, ids);
    return new Map(rows.map((row) => [row.id, this.mapper.toAuthor(row)]));
  }
}
