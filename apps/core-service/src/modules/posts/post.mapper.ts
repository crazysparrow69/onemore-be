import { Injectable } from '@nestjs/common';
import type { Photo } from '../media';
import type { Author } from '../user-cards';
import type { WorkoutCard } from '../workouts';
import type { Comment } from './comment.response';
import type { Post } from './post.response';
import type { PostRow } from './posts.repository';

@Injectable()
export class PostMapper {
  toPost(
    viewerId: string,
    row: PostRow,
    parts: {
      author: Author;
      media: Photo[];
      workout: WorkoutCard | null;
      likers: Author[];
      topComments: Comment[];
    },
  ): Post {
    return {
      id: row.id,
      author: parts.author,
      isMine: row.authorId === viewerId,
      text: row.text,
      media: parts.media,
      workout: parts.workout,
      likeCount: row.likeCount,
      commentCount: row.commentCount,
      likedByMe: row.likedByMe,
      likers: parts.likers,
      topComments: parts.topComments,
      hidden: row.hiddenAt !== null,
      createdAt: row.createdAt.toISOString(),
      editedAt: row.editedAt?.toISOString() ?? null,
    };
  }
}
