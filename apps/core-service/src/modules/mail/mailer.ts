export const MAILER = Symbol('MAILER');

export type MailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  idempotencyKey: string;
};

export type Mailer = {
  send(message: MailMessage): Promise<void>;
};

export class MailDeliveryError extends Error {
  constructor(
    readonly retryable: boolean,
    readonly status?: number,
  ) {
    super(
      status === undefined
        ? 'Mail provider is unreachable'
        : `Mail provider answered ${status}`,
    );
    this.name = 'MailDeliveryError';
  }
}
