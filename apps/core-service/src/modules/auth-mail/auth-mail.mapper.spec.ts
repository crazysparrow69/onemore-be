import { describe, expect, it } from 'vitest';
import { AuthMailMapper } from './auth-mail.mapper';
import type { SendOtpEvent } from './neon-webhook.schema';

function event(
  otpType: string,
  data: Partial<SendOtpEvent['event_data']> = {},
): SendOtpEvent {
  return {
    event_id: 'event-1',
    event_type: 'send.otp',
    timestamp: '2026-11-29T12:00:00.000Z',
    user: { id: 'user-1', email: 'a@example.com' },
    event_data: {
      otp_code: '123456',
      otp_type: otpType,
      expires_at: '2026-11-29T12:15:00.000Z',
      ...data,
    },
  };
}

describe('AuthMailMapper', () => {
  const mapper = new AuthMailMapper();

  it('maps the Neon code types to email kinds', () => {
    expect(mapper.kindOf(event('email-verification'))).toBe('verify-email');
    expect(mapper.kindOf(event('forget-password'))).toBe('reset-password');
  });

  it('has no kind for sign-in codes or sms delivery', () => {
    expect(mapper.kindOf(event('sign-in'))).toBeUndefined();
    expect(
      mapper.kindOf(
        event('email-verification', { delivery_preference: 'sms' }),
      ),
    ).toBeUndefined();
  });

  it('counts the validity in minutes', () => {
    expect(mapper.validityMinutes(event('email-verification'))).toBe(15);
    expect(
      mapper.validityMinutes(
        event('email-verification', { expires_at: '2026-11-29T12:10:00.000Z' }),
      ),
    ).toBe(10);
  });

  it('falls back to 15 minutes for unusable or extreme times', () => {
    expect(
      mapper.validityMinutes(event('email-verification', { expires_at: 'x' })),
    ).toBe(15);
    expect(
      mapper.validityMinutes(
        event('email-verification', { expires_at: '2026-11-29T20:00:00.000Z' }),
      ),
    ).toBe(15);
  });
});
