import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { CODE_LENGTH } from './account-deletion.constants';

export function generateCode(): string {
  return String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
}

export function hashCode(userId: string, code: string): string {
  return createHash('sha256').update(`${userId}:${code}`).digest('hex');
}

export function codeMatches(
  storedHash: string,
  userId: string,
  code: string,
): boolean {
  const stored = Buffer.from(storedHash, 'hex');
  const given = Buffer.from(hashCode(userId, code), 'hex');
  return stored.length === given.length && timingSafeEqual(stored, given);
}
