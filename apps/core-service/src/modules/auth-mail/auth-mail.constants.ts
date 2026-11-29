import type { OtpEmailKind } from '../mail/otp-email';

export const SEND_OTP_EVENT = 'send.otp';

export const KIND_BY_OTP_TYPE: Record<string, OtpEmailKind | undefined> = {
  'email-verification': 'verify-email',
  'forget-password': 'reset-password',
};

export const DEFAULT_VALIDITY_MINUTES = 15;
export const MAX_VALIDITY_MINUTES = 60;

export const WEBHOOK_MAX_AGE_MS = 5 * 60 * 1000;
export const WEBHOOK_TIMESTAMP_FORMAT = /^\d{10,16}$/;
