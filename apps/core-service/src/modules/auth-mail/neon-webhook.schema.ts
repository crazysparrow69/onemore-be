import { z } from 'zod';

export const neonWebhookEventSchema = z.looseObject({
  event_id: z.string().min(1),
  event_type: z.string().min(1),
});

export const sendOtpEventSchema = z.looseObject({
  event_id: z.string().min(1).max(200),
  event_type: z.literal('send.otp'),
  timestamp: z.string().optional(),
  user: z.looseObject({
    id: z.string().min(1),
    email: z.string().min(1),
  }),
  event_data: z.looseObject({
    otp_code: z.string().regex(/^\d{4,10}$/),
    otp_type: z.string(),
    expires_at: z.string().optional(),
    delivery_preference: z.string().optional(),
  }),
});

export type SendOtpEvent = z.infer<typeof sendOtpEventSchema>;
