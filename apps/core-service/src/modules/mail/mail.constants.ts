export const RESEND_ENDPOINT = 'https://api.resend.com/emails';
export const SENDER_LOCAL_PART = 'no-reply';

export const REQUEST_TIMEOUT_MS = 6000;
export const RETRYABLE_STATUSES = new Set([408, 409, 429]);
