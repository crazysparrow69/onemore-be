import { describe, expect, it } from 'vitest';
import { CODE_PATTERN } from './account-deletion.constants';
import { codeMatches, generateCode, hashCode } from './deletion-code';

describe('deletion code', () => {
  it('generates six digits, keeping leading zeros', () => {
    for (let index = 0; index < 500; index += 1) {
      expect(generateCode()).toMatch(CODE_PATTERN);
    }
  });

  it('does not always generate the same code', () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateCode()));

    expect(codes.size).toBeGreaterThan(1);
  });

  it('hashes to a stable hex digest that hides the code', () => {
    const hash = hashCode('user-1', '123456');

    expect(hash).toBe(hashCode('user-1', '123456'));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain('123456');
  });

  it('ties the hash to the user', () => {
    expect(hashCode('user-1', '123456')).not.toBe(hashCode('user-2', '123456'));
  });

  it('matches the right code only', () => {
    const hash = hashCode('user-1', '123456');

    expect(codeMatches(hash, 'user-1', '123456')).toBe(true);
    expect(codeMatches(hash, 'user-1', '123457')).toBe(false);
    expect(codeMatches(hash, 'user-2', '123456')).toBe(false);
  });

  it('does not match a malformed stored hash', () => {
    expect(codeMatches('zz', 'user-1', '123456')).toBe(false);
    expect(codeMatches('', 'user-1', '123456')).toBe(false);
  });
});
