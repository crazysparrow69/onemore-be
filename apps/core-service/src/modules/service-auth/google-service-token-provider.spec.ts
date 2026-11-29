import type { GoogleAuth } from 'google-auth-library';
import { describe, expect, it, vi } from 'vitest';
import { GoogleServiceTokenProvider } from './google-service-token-provider';
import { NoServiceTokenProvider } from './no-service-token-provider';

function authWith(headers: Headers) {
  const getIdTokenClient = vi
    .fn()
    .mockResolvedValue({ getRequestHeaders: () => Promise.resolve(headers) });
  return {
    auth: { getIdTokenClient } as unknown as GoogleAuth,
    getIdTokenClient,
  };
}

describe('GoogleServiceTokenProvider', () => {
  it('returns the Bearer header of an ID token for the audience', async () => {
    const { auth, getIdTokenClient } = authWith(
      new Headers({ Authorization: 'Bearer id-token' }),
    );

    const header = await new GoogleServiceTokenProvider(auth).authorizationFor(
      'https://nutrition.example.test',
    );

    expect(getIdTokenClient).toHaveBeenCalledWith(
      'https://nutrition.example.test',
    );
    expect(header).toBe('Bearer id-token');
  });

  it('fails when Google gives no token', async () => {
    const { auth } = authWith(new Headers());

    await expect(
      new GoogleServiceTokenProvider(auth).authorizationFor('https://a.test'),
    ).rejects.toThrow('no ID token');
  });

  it('passes on a failure to reach the metadata server', async () => {
    const auth = {
      getIdTokenClient: vi.fn().mockRejectedValue(new Error('no metadata')),
    } as unknown as GoogleAuth;

    await expect(
      new GoogleServiceTokenProvider(auth).authorizationFor('https://a.test'),
    ).rejects.toThrow('no metadata');
  });
});

describe('NoServiceTokenProvider', () => {
  it('sends no authorization', async () => {
    await expect(
      new NoServiceTokenProvider().authorizationFor(),
    ).resolves.toBeUndefined();
  });
});
