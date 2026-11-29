import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestJwt, type TestJwt } from '../../../test/support/jwt-fixture';
import { NeonWebhookVerifier } from './neon-webhook.verifier';

describe('NeonWebhookVerifier', () => {
  let jwt: TestJwt;
  let verifier: NeonWebhookVerifier;
  const body = JSON.stringify({ event_type: 'send.otp', n: 1 });

  beforeAll(async () => {
    jwt = await createTestJwt();
    verifier = new NeonWebhookVerifier(jwt.jwks);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function signed(raw = body, timestamp = String(Date.now())) {
    return {
      rawBody: Buffer.from(raw),
      signature: await jwt.signWebhook(raw, timestamp),
      timestamp,
    };
  }

  it('accepts a body signed by Neon', async () => {
    await expect(verifier.verify(await signed())).resolves.toBeUndefined();
  });

  it('rejects a body that changed after signing', async () => {
    const webhook = await signed();
    await expect(
      verifier.verify({ ...webhook, rawBody: Buffer.from(`${body} `) }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('rejects another timestamp than the signed one', async () => {
    const webhook = await signed();
    await expect(
      verifier.verify({ ...webhook, timestamp: String(Date.now() + 1) }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('rejects a signature made with a foreign key', async () => {
    const other = await createTestJwt();
    const webhook = await signed();
    const foreign = await other.signWebhook(body, webhook.timestamp);
    await expect(
      verifier.verify({ ...webhook, signature: foreign }),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('rejects a request older than five minutes', async () => {
    const old = String(Date.now() - 6 * 60 * 1000);
    await expect(
      verifier.verify(await signed(body, old)),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('rejects a timestamp from the far future', async () => {
    const future = String(Date.now() + 6 * 60 * 1000);
    await expect(
      verifier.verify(await signed(body, future)),
    ).rejects.toMatchObject({ status: 401 });
  });

  it.each([
    ['a missing signature', { signature: undefined }],
    ['a missing timestamp', { timestamp: undefined }],
    ['a missing body', { rawBody: undefined }],
    ['a signature that is not detached', { signature: 'a.b.c' }],
    ['a malformed signature', { signature: 'garbage' }],
    ['a non-numeric timestamp', { timestamp: 'yesterday' }],
  ])('rejects %s', async (_name, override) => {
    const webhook = { ...(await signed()), ...override };
    await expect(verifier.verify(webhook)).rejects.toMatchObject({
      status: 401,
    });
  });
});
