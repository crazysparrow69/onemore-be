import { describe, expect, it, vi } from 'vitest';
import type { ServiceTokenProvider } from '../../service-auth/service-token-provider';
import { HttpNutritionData } from './http-nutrition-data';

const BASE = 'https://nutrition.example.test';

function gateway(
  fetchImpl: typeof fetch,
  authorization: string | null = 'Bearer id-token',
) {
  const authorizationFor = vi
    .fn<ServiceTokenProvider['authorizationFor']>()
    .mockResolvedValue(authorization ?? undefined);
  const nutrition = new HttpNutritionData({
    baseUrl: BASE,
    tokens: { authorizationFor },
    fetch: fetchImpl,
  });
  return { nutrition, authorizationFor };
}

function answering(status: number) {
  return vi.fn<typeof fetch>(() =>
    Promise.resolve(new Response(null, { status })),
  );
}

describe('HttpNutritionData', () => {
  it('asks the nutrition service to delete the user with an ID token for its URL', async () => {
    const fetchImpl = answering(204);
    const { nutrition, authorizationFor } = gateway(fetchImpl);

    await nutrition.removeUserData('user-1');

    expect(authorizationFor).toHaveBeenCalledWith(BASE);
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe(`${BASE}/internal/users/user-1`);
    expect(init?.method).toBe('DELETE');
    expect(init?.headers).toEqual({ Authorization: 'Bearer id-token' });
  });

  it('sends no Authorization header when service auth is off', async () => {
    const fetchImpl = answering(204);

    await gateway(fetchImpl, null).nutrition.removeUserData('user-1');

    expect(fetchImpl.mock.calls[0]?.[1]?.headers).toEqual({});
  });

  it('encodes the user id', async () => {
    const fetchImpl = answering(204);

    await gateway(fetchImpl).nutrition.removeUserData('a/b');

    expect(fetchImpl.mock.calls[0]?.[0]).toBe(`${BASE}/internal/users/a%2Fb`);
  });

  it.each([401, 403, 500, 502])(
    'fails when the service answers %i',
    async (status) => {
      await expect(
        gateway(answering(status)).nutrition.removeUserData('user-1'),
      ).rejects.toThrow(`Nutrition service answered ${String(status)}`);
    },
  );

  it('does not call the service when no token can be obtained', async () => {
    const fetchImpl = answering(204);
    const { nutrition, authorizationFor } = gateway(fetchImpl);
    authorizationFor.mockRejectedValue(new Error('no metadata server'));

    await expect(nutrition.removeUserData('user-1')).rejects.toThrow(
      'no metadata server',
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
