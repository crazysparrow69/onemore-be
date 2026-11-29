import { describe, expect, it, vi } from 'vitest';
import { MailDeliveryError, type MailMessage } from './mailer';
import { ResendMailer } from './resend-mailer';

const message: MailMessage = {
  to: 'user@example.com',
  subject: 'Subject',
  html: '<p>Hi</p>',
  text: 'Hi',
  idempotencyKey: 'event-1',
};

function mailer(fetchImpl: typeof fetch): ResendMailer {
  return new ResendMailer({
    apiKey: 're_key',
    from: 'onemore <noreply@mail.example.test>',
    fetch: fetchImpl,
  });
}

describe('ResendMailer', () => {
  it('posts the message to Resend with the key and the idempotency key', async () => {
    const fetchImpl = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response('{"id":"1"}', { status: 200 })),
    );
    await mailer(fetchImpl).send(message);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe('https://api.resend.com/emails');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer re_key',
      'Idempotency-Key': 'event-1',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      from: 'onemore <noreply@mail.example.test>',
      to: ['user@example.com'],
      subject: 'Subject',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
  });

  it.each([429, 500, 503])('marks %i as retryable', async (status) => {
    const fetchImpl = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response('{}', { status })),
    );
    await expect(mailer(fetchImpl).send(message)).rejects.toMatchObject({
      retryable: true,
      status,
    });
  });

  it.each([400, 401, 403, 422])('marks %i as final', async (status) => {
    const fetchImpl = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response('{}', { status })),
    );
    await expect(mailer(fetchImpl).send(message)).rejects.toMatchObject({
      retryable: false,
      status,
    });
  });

  it('marks a network failure as retryable', async () => {
    const fetchImpl = vi.fn<typeof fetch>(() =>
      Promise.reject(new TypeError('fetch failed')),
    );
    const error = await mailer(fetchImpl)
      .send(message)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(MailDeliveryError);
    expect(error).toMatchObject({ retryable: true });
  });

  it('does not put the API key into the error', async () => {
    const fetchImpl = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response('{}', { status: 401 })),
    );
    const error = await mailer(fetchImpl)
      .send(message)
      .catch((caught: unknown) => caught as Error);
    expect((error as Error).message).not.toContain('re_key');
  });
});
