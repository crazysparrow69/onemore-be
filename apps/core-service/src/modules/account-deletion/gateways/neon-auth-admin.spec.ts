import { describe, expect, it, vi } from 'vitest';
import { NeonAuthAdmin } from './neon-auth-admin';

function admin(fetchImpl: typeof fetch): NeonAuthAdmin {
  return new NeonAuthAdmin({
    apiKey: 'napi_key',
    projectId: 'proud-sun-123456',
    branchId: 'br-cool-water-123456',
    fetch: fetchImpl,
  });
}

function answering(status: number) {
  return vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response('{}', { status })),
  );
}

describe('NeonAuthAdmin', () => {
  it('deletes the auth user of the branch with the API key', async () => {
    const fetchImpl = answering(200);

    await admin(fetchImpl).deleteUser('user-1');

    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe(
      'https://console.neon.tech/api/v2/projects/proud-sun-123456/branches/br-cool-water-123456/auth/users/user-1',
    );
    expect(init?.method).toBe('DELETE');
    expect(init?.headers).toMatchObject({
      Authorization: 'Bearer napi_key',
    });
  });

  it('encodes the user id', async () => {
    const fetchImpl = answering(200);

    await admin(fetchImpl).deleteUser('a/b?c');

    expect(fetchImpl.mock.calls[0]?.[0]).toMatch(/\/auth\/users\/a%2Fb%3Fc$/);
  });

  it('treats a user that is already gone as deleted', async () => {
    await expect(admin(answering(404)).deleteUser('user-1')).resolves.toBe(
      undefined,
    );
  });

  it.each([401, 403, 429, 500])(
    'fails when Neon answers %i',
    async (status) => {
      await expect(
        admin(answering(status)).deleteUser('user-1'),
      ).rejects.toThrow(`Neon API answered ${String(status)}`);
    },
  );

  it('never puts the API key into the error', async () => {
    await expect(
      admin(answering(500)).deleteUser('user-1'),
    ).rejects.not.toThrow(/napi_key/);
  });

  it('passes on a network failure', async () => {
    const fetchImpl = vi.fn<typeof fetch>(() =>
      Promise.reject(new TypeError('fetch failed')),
    );

    await expect(admin(fetchImpl).deleteUser('user-1')).rejects.toThrow(
      'fetch failed',
    );
  });
});
