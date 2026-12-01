import { HttpStatus } from '@nestjs/common';

export const MAX_NAME_LENGTH = 80;

export const MAX_NOTES_LENGTH = 1000;

export const MAX_CURSOR_LENGTH = 300;

export const CONTROL_CHARACTER = /(?![\t\n\r\f\v])\p{Cc}/u;

export const VERSION_BYTE = 6;

export const VARIANT_BYTE = 8;

export const TIMESTAMP_BYTES = 6;

export const CODE_BY_STATUS: Partial<Record<number, string>> = {
  [HttpStatus.BAD_REQUEST]: 'BAD_REQUEST',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHORIZED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
};

export const DESCRIPTIONS = {
  400: 'Validation failed',
  401: 'Missing or invalid access token',
  403: 'Not allowed',
  404: 'Not found',
  409: 'Conflict: the value is already used or a limit is reached (for example NICKNAME_TAKEN, EXERCISE_LIMIT_REACHED)',
  429: 'Too many requests: a per-user limit is reached (for example MEDIA_UPLOAD_LIMIT)',
  502: 'A dependency failed (for example MAIL_DELIVERY_FAILED, ACCOUNT_DELETION_FAILED)',
  503: 'Dependency unavailable',
} as const satisfies Record<number, string>;
