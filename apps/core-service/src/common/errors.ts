import { HttpStatus } from '@nestjs/common';
import { AppException } from './app.exception';

const CATALOG = {
  UNAUTHORIZED: [HttpStatus.UNAUTHORIZED, 'Unauthorized'],
  FORBIDDEN: [HttpStatus.FORBIDDEN, 'Forbidden'],
  CONFLICT: [HttpStatus.CONFLICT, 'Conflict'],
  INTERNAL_ERROR: [HttpStatus.INTERNAL_SERVER_ERROR, 'Internal server error'],
  INVALID_WEBHOOK_EVENT: [
    HttpStatus.BAD_REQUEST,
    'The webhook event is malformed',
  ],
  MAIL_DELIVERY_FAILED: [
    HttpStatus.BAD_GATEWAY,
    'The email could not be delivered',
  ],
  DELETION_CODE_INVALID: [HttpStatus.BAD_REQUEST, 'The code is wrong'],
  DELETION_CODE_EXPIRED: [
    HttpStatus.BAD_REQUEST,
    'The code has expired, request a new one',
  ],
  DELETION_CODE_ATTEMPTS_EXCEEDED: [
    HttpStatus.TOO_MANY_REQUESTS,
    'Too many wrong codes, request a new one',
  ],
  DELETION_CODE_TOO_SOON: [
    HttpStatus.TOO_MANY_REQUESTS,
    'Wait a little before requesting another code',
  ],
  ACCOUNT_DELETION_FAILED: [
    HttpStatus.BAD_GATEWAY,
    'The account could not be deleted, try again',
  ],
  USER_NOT_FOUND: [HttpStatus.NOT_FOUND, 'User not found'],
  PROFILE_REQUIRED: [
    HttpStatus.CONFLICT,
    'Create the profile before using this feature',
  ],
  NICKNAME_TAKEN: [HttpStatus.CONFLICT, 'Nickname is already used'],
  EMAIL_TAKEN: [HttpStatus.CONFLICT, 'Email is already used'],
  NICKNAME_REQUIRED: [
    HttpStatus.CONFLICT,
    'Choose a nickname before using social features',
  ],
  NICKNAME_PERMANENT: [
    HttpStatus.BAD_REQUEST,
    'The nickname cannot be removed',
  ],
  PROFILE_PRIVATE: [HttpStatus.FORBIDDEN, 'This profile is private'],
  FOLLOW_SELF: [HttpStatus.BAD_REQUEST, 'You cannot follow yourself'],
  FOLLOW_REQUEST_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Follow request not found'],
  BLOCK_SELF: [HttpStatus.BAD_REQUEST, 'You cannot block yourself'],
  USER_BLOCKED: [HttpStatus.CONFLICT, 'Unblock the user first'],
  POST_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Post not found'],
  POST_EMPTY: [
    HttpStatus.BAD_REQUEST,
    'A post needs text, a photo or a workout',
  ],
  POST_WORKOUT_NOT_FOUND: [
    HttpStatus.BAD_REQUEST,
    'The workout does not exist or is not yours',
  ],
  COMMENT_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Comment not found'],
  REPORT_TARGET_NOT_FOUND: [
    HttpStatus.NOT_FOUND,
    'The reported item was not found',
  ],
  REPORT_SELF: [HttpStatus.BAD_REQUEST, 'You cannot report your own content'],
  REPORT_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Report not found'],
  ACCOUNT_BLOCKED: [
    HttpStatus.FORBIDDEN,
    'Social features are blocked for this account',
  ],
  ADMIN_SELF_ACTION: [
    HttpStatus.CONFLICT,
    'An admin cannot do this to their own account',
  ],
  ADMIN_TARGET_IS_ADMIN: [
    HttpStatus.CONFLICT,
    'This action is not allowed on another admin',
  ],
  EXERCISE_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Exercise not found'],
  EXERCISE_READ_ONLY: [
    HttpStatus.FORBIDDEN,
    'Catalog exercises cannot be changed',
  ],
  EXERCISE_LIMIT_REACHED: [HttpStatus.CONFLICT, 'Too many own exercises'],
  EXERCISE_TYPE_LOCKED: [
    HttpStatus.CONFLICT,
    'The type cannot change because the exercise is used in a workout or a program',
  ],
  EXERCISE_CHANGED: [
    HttpStatus.CONFLICT,
    'An exercise changed while saving, try again',
  ],
  MEDIA_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Media not found'],
  MEDIA_SIGNATURE_INVALID: [
    HttpStatus.BAD_REQUEST,
    'The upload could not be verified',
  ],
  MEDIA_PURPOSE_MISMATCH: [
    HttpStatus.BAD_REQUEST,
    'The file was uploaded for another purpose',
  ],
  MEDIA_NOT_READY: [HttpStatus.CONFLICT, 'The upload is not finished'],
  MEDIA_IN_USE: [HttpStatus.CONFLICT, 'The file is already used'],
  MEDIA_UPLOAD_LIMIT: [
    HttpStatus.TOO_MANY_REQUESTS,
    'Too many unfinished uploads',
  ],
  SET_VALUES_INVALID: [
    HttpStatus.BAD_REQUEST,
    'Set values do not match the exercise type',
  ],
  WORKOUT_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Workout not found'],
  WORKOUT_EMPTY: [HttpStatus.BAD_REQUEST, 'Mark at least one set as completed'],
  WORKOUT_TIME_INVALID: [HttpStatus.BAD_REQUEST, 'The workout time is invalid'],
  WORKOUT_EXERCISE_NOT_FOUND: [
    HttpStatus.BAD_REQUEST,
    'The exercise does not exist or is not available',
  ],
  TEMPLATE_NOT_FOUND: [HttpStatus.NOT_FOUND, 'Program not found'],
  TEMPLATE_LIMIT_REACHED: [HttpStatus.CONFLICT, 'Too many programs'],
  TEMPLATE_EXERCISE_NOT_FOUND: [
    HttpStatus.BAD_REQUEST,
    'The exercise does not exist or is not available',
  ],
} as const satisfies Record<string, readonly [HttpStatus, string]>;

export type ErrorCode = keyof typeof CATALOG;

export type ErrorOptions = { message?: string; details?: unknown };

export function appError(
  code: ErrorCode,
  options: ErrorOptions = {},
): AppException {
  const [status, message] = CATALOG[code];
  return new AppException(
    status,
    code,
    options.message ?? message,
    options.details,
  );
}
