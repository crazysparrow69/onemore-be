import { Injectable } from '@nestjs/common';
import { followStateOf } from '../access';
import type { Author, UserCard } from './user-card.response';
import type { UserCardRow } from './user-cards.repository';

@Injectable()
export class UserCardMapper {
  toAuthor(row: UserCardRow): Author {
    return {
      id: row.id,
      nickname: row.nickname ?? '',
      name: row.name,
      avatar: row.avatarKey,
    };
  }

  toCard(viewerId: string, row: UserCardRow): UserCard {
    return {
      ...this.toAuthor(row),
      isMe: row.id === viewerId,
      follow: followStateOf(row.followStatus),
    };
  }
}
