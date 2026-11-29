import {
  REQUEST_TIMEOUT_MS,
  RESEND_ENDPOINT,
  RETRYABLE_STATUSES,
} from './mail.constants';
import { MailDeliveryError, type Mailer, type MailMessage } from './mailer';

export type ResendMailerOptions = {
  apiKey: string;
  from: string;
  fetch?: typeof fetch;
};

export class ResendMailer implements Mailer {
  private readonly send_: typeof fetch;

  constructor(private readonly options: ResendMailerOptions) {
    this.send_ = options.fetch ?? fetch;
  }

  async send(message: MailMessage): Promise<void> {
    let response: Response;
    try {
      response = await this.send_(RESEND_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': message.idempotencyKey,
        },
        body: JSON.stringify({
          from: this.options.from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new MailDeliveryError(true);
    }
    if (response.ok) {
      return;
    }
    throw new MailDeliveryError(isRetryable(response.status), response.status);
  }
}

function isRetryable(status: number): boolean {
  return status >= 500 || RETRYABLE_STATUSES.has(status);
}
