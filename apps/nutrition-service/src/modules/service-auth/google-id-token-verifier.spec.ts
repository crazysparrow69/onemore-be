import type { LoginTicket, OAuth2Client } from 'google-auth-library';
import { describe, expect, it, vi } from 'vitest';
import { GoogleIdTokenVerifier } from './google-id-token-verifier';

function clientAnswering(payload: object | undefined): OAuth2Client {
  const ticket = { getPayload: () => payload } as unknown as LoginTicket;
  return {
    verifyIdToken: vi.fn().mockResolvedValue(ticket),
  } as unknown as OAuth2Client;
}

describe('GoogleIdTokenVerifier', () => {
  it('asks Google to check the token for the audience', async () => {
    const verifyIdToken = vi.fn().mockResolvedValue({
      getPayload: () => ({ email: 'a@x.test', email_verified: true }),
    });
    const client = { verifyIdToken } as unknown as OAuth2Client;

    await new GoogleIdTokenVerifier(client).verify('token', 'https://aud.test');

    expect(verifyIdToken).toHaveBeenCalledWith({
      idToken: 'token',
      audience: 'https://aud.test',
    });
  });

  it('returns the lower-cased email and its verification flag', async () => {
    const client = clientAnswering({
      email: 'SA@Project.Test',
      email_verified: true,
    });

    await expect(
      new GoogleIdTokenVerifier(client).verify('t', 'a'),
    ).resolves.toEqual({ email: 'sa@project.test', emailVerified: true });
  });

  it('treats a missing email_verified as unverified', async () => {
    const client = clientAnswering({ email: 'a@x.test' });

    await expect(
      new GoogleIdTokenVerifier(client).verify('t', 'a'),
    ).resolves.toEqual({ email: 'a@x.test', emailVerified: false });
  });

  it('fails when the token carries no email', async () => {
    const client = clientAnswering({});

    await expect(
      new GoogleIdTokenVerifier(client).verify('t', 'a'),
    ).rejects.toThrow('no email');
  });

  it('passes on the rejection of an invalid token', async () => {
    const client = {
      verifyIdToken: vi.fn().mockRejectedValue(new Error('Wrong recipient')),
    } as unknown as OAuth2Client;

    await expect(
      new GoogleIdTokenVerifier(client).verify('t', 'a'),
    ).rejects.toThrow('Wrong recipient');
  });
});
