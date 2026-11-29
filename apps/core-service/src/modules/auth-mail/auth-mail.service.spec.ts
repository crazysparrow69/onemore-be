import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MailDeliveryError, type MailMessage } from '../mail/mailer';
import type { UserRecord } from '../users/users.repository';
import { AuthMailMapper } from './auth-mail.mapper';
import { AuthMailService } from './auth-mail.service';
import type { SendOtpEvent } from './neon-webhook.schema';

function event(
  otpType: string,
  overrides: Partial<SendOtpEvent['event_data']> = {},
): SendOtpEvent {
  return {
    event_id: 'event-1',
    event_type: 'send.otp',
    timestamp: '2026-11-29T12:00:00.000Z',
    user: { id: 'user-1', email: 'Serhii@Example.com' },
    event_data: {
      otp_code: '123456',
      otp_type: otpType,
      expires_at: '2026-11-29T12:15:00.000Z',
      ...overrides,
    },
  };
}

describe('AuthMailService', () => {
  const send = vi.fn<(message: MailMessage) => Promise<void>>();
  const findUser = vi.fn<(id: string) => Promise<UserRecord | null>>();
  const findHint = vi.fn<(email: string) => Promise<'en' | 'uk' | null>>();
  const upsertHint = vi.fn();
  let service: AuthMailService;

  beforeEach(() => {
    send.mockReset().mockResolvedValue(undefined);
    findUser.mockReset().mockResolvedValue(null);
    findHint.mockReset().mockResolvedValue(null);
    upsertHint.mockReset();
    service = new AuthMailService(
      { send },
      { findById: findUser } as never,
      { find: findHint, upsert: upsertHint } as never,
      new AuthMailMapper(),
    );
  });

  it('sends the verification code to the lowercased address', async () => {
    await service.sendOtp(event('email-verification'));

    expect(send).toHaveBeenCalledTimes(1);
    const message = send.mock.calls[0]?.[0];
    expect(message?.to).toBe('serhii@example.com');
    expect(message?.subject).toContain('123456');
    expect(message?.idempotencyKey).toBe('event-1');
    expect(message?.text).toContain('15 ');
  });

  it('sends the password reset code', async () => {
    await service.sendOtp(event('forget-password'));
    expect(send.mock.calls[0]?.[0].subject).toContain('123456');
  });

  it('writes in the saved language of a known user', async () => {
    findUser.mockResolvedValue({ language: 'uk' } as UserRecord);
    findHint.mockResolvedValue('en');
    await service.sendOtp(event('forget-password'));
    expect(send.mock.calls[0]?.[0].subject).toContain('скидання пароля');
  });

  it('uses the remembered language when the user has no profile yet', async () => {
    findHint.mockResolvedValue('uk');
    await service.sendOtp(event('email-verification'));
    expect(findHint).toHaveBeenCalledWith('serhii@example.com');
    expect(send.mock.calls[0]?.[0].subject).toContain('підтвердження');
  });

  it('falls back to English when nothing is known', async () => {
    await service.sendOtp(event('email-verification'));
    expect(send.mock.calls[0]?.[0].subject).toContain('confirmation');
  });

  it('counts the validity from the event times', async () => {
    await service.sendOtp(
      event('email-verification', { expires_at: '2026-11-29T12:10:00.000Z' }),
    );
    expect(send.mock.calls[0]?.[0].text).toContain('valid for 10 minutes');
  });

  it('falls back to 15 minutes when the times are unusable', async () => {
    await service.sendOtp(event('email-verification', { expires_at: 'soon' }));
    expect(send.mock.calls[0]?.[0].text).toContain('valid for 15 minutes');
  });

  it.each(['sign-in', 'something-new'])(
    'skips a %s code without failing',
    async (otpType) => {
      await expect(service.sendOtp(event(otpType))).resolves.toBeUndefined();
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('skips a code meant for sms', async () => {
    await service.sendOtp(
      event('email-verification', { delivery_preference: 'sms' }),
    );
    expect(send).not.toHaveBeenCalled();
  });

  it('asks Neon to retry when the provider is down', async () => {
    send.mockRejectedValue(new MailDeliveryError(true, 503));
    await expect(
      service.sendOtp(event('email-verification')),
    ).rejects.toMatchObject({
      status: 502,
      response: { code: 'MAIL_DELIVERY_FAILED' },
    });
  });

  it('does not ask Neon to retry when the provider refuses the message', async () => {
    send.mockRejectedValue(new MailDeliveryError(false, 422));
    await expect(
      service.sendOtp(event('email-verification')),
    ).resolves.toBeUndefined();
  });

  it('stores the language for an address', async () => {
    await service.rememberLocale('a@example.com', 'uk');
    expect(upsertHint).toHaveBeenCalledWith('a@example.com', 'uk');
  });

  describe('localeFor', () => {
    it('prefers the saved language of the user', async () => {
      findUser.mockResolvedValue({ language: 'uk' } as UserRecord);

      await expect(service.localeFor('user-1', 'a@example.com')).resolves.toBe(
        'uk',
      );
      expect(findHint).not.toHaveBeenCalled();
    });

    it('looks the hint up by the lowercased address', async () => {
      findHint.mockResolvedValue('uk');

      await expect(service.localeFor('user-1', 'A@Example.com')).resolves.toBe(
        'uk',
      );
      expect(findHint).toHaveBeenCalledWith('a@example.com');
    });

    it('falls back to English', async () => {
      await expect(service.localeFor('user-1', 'a@example.com')).resolves.toBe(
        'en',
      );
    });
  });
});
