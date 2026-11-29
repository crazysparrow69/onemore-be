import { Injectable } from '@nestjs/common';
import type { OtpEmailKind } from '../mail/otp-email';
import {
  DEFAULT_VALIDITY_MINUTES,
  KIND_BY_OTP_TYPE,
  MAX_VALIDITY_MINUTES,
} from './auth-mail.constants';
import type { SendOtpEvent } from './neon-webhook.schema';

@Injectable()
export class AuthMailMapper {
  kindOf(event: SendOtpEvent): OtpEmailKind | undefined {
    const { otp_type: otpType, delivery_preference: delivery } =
      event.event_data;
    return delivery === 'sms' ? undefined : KIND_BY_OTP_TYPE[otpType];
  }

  validityMinutes(event: SendOtpEvent): number {
    const from = event.timestamp ? Date.parse(event.timestamp) : Date.now();
    const until = event.event_data.expires_at
      ? Date.parse(event.event_data.expires_at)
      : Number.NaN;
    if (Number.isNaN(from) || Number.isNaN(until)) {
      return DEFAULT_VALIDITY_MINUTES;
    }
    const minutes = Math.round((until - from) / 60_000);
    return minutes >= 1 && minutes <= MAX_VALIDITY_MINUTES
      ? minutes
      : DEFAULT_VALIDITY_MINUTES;
  }
}
