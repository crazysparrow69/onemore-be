import { describe, expect, it } from 'vitest';
import { renderOtpEmail, type OtpEmailKind } from './otp-email';

const KINDS: OtpEmailKind[] = [
  'verify-email',
  'reset-password',
  'delete-account',
];

describe('renderOtpEmail', () => {
  it.each(KINDS)('puts the code into every part of the %s email', (kind) => {
    const email = renderOtpEmail({
      kind,
      locale: 'uk',
      code: '123456',
      expiresInMinutes: 15,
    });
    expect(email.subject).toContain('123456');
    expect(email.text).toContain('123456');
    expect(email.html).toContain('1 2 3 4 5 6');
  });

  it('writes in the language of the user', () => {
    const uk = renderOtpEmail({
      kind: 'verify-email',
      locale: 'uk',
      code: '111111',
      expiresInMinutes: 15,
    });
    const en = renderOtpEmail({
      kind: 'verify-email',
      locale: 'en',
      code: '111111',
      expiresInMinutes: 15,
    });
    expect(uk.subject).toContain('підтвердження');
    expect(uk.html).toContain('lang="uk"');
    expect(en.subject).toContain('confirmation');
    expect(en.html).toContain('lang="en"');
  });

  it('tells the password reset email apart from the verification one', () => {
    const reset = renderOtpEmail({
      kind: 'reset-password',
      locale: 'en',
      code: '222222',
      expiresInMinutes: 15,
    });
    expect(reset.subject).toContain('password reset');
    expect(reset.text).toContain('your password stays the same');
  });

  it('warns that the account deletion is permanent', () => {
    const uk = renderOtpEmail({
      kind: 'delete-account',
      locale: 'uk',
      code: '555555',
      expiresInMinutes: 15,
    });
    const en = renderOtpEmail({
      kind: 'delete-account',
      locale: 'en',
      code: '555555',
      expiresInMinutes: 15,
    });
    expect(uk.subject).toContain('видалення акаунту');
    expect(uk.text).toContain('назавжди');
    expect(en.subject).toContain('account deletion');
    expect(en.text).toContain('permanently');
  });

  it.each([
    [1, 'хвилина'],
    [2, 'хвилини'],
    [5, 'хвилин'],
    [11, 'хвилин'],
    [15, 'хвилин'],
    [21, 'хвилина'],
    [22, 'хвилини'],
  ])('declines %i minutes in Ukrainian', (minutes, word) => {
    const email = renderOtpEmail({
      kind: 'verify-email',
      locale: 'uk',
      code: '333333',
      expiresInMinutes: minutes,
    });
    expect(email.text).toContain(`Код діє ${minutes} ${word}.`);
  });

  it('declines one minute in English', () => {
    const email = renderOtpEmail({
      kind: 'verify-email',
      locale: 'en',
      code: '444444',
      expiresInMinutes: 1,
    });
    expect(email.text).toContain('valid for 1 minute.');
  });
});
