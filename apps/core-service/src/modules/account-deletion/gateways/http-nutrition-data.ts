import { GATEWAY_TIMEOUT_MS } from '../account-deletion.constants';
import type { ServiceTokenProvider } from '../../service-auth/service-token-provider';
import type { NutritionData } from './nutrition-data';

export type HttpNutritionDataOptions = {
  baseUrl: string;
  tokens: ServiceTokenProvider;
  fetch?: typeof fetch;
};

export class HttpNutritionData implements NutritionData {
  private readonly request: typeof fetch;

  constructor(private readonly options: HttpNutritionDataOptions) {
    this.request = options.fetch ?? fetch;
  }

  async removeUserData(userId: string): Promise<void> {
    const { baseUrl, tokens } = this.options;
    const authorization = await tokens.authorizationFor(baseUrl);
    const response = await this.request(
      `${baseUrl}/internal/users/${encodeURIComponent(userId)}`,
      {
        method: 'DELETE',
        headers: authorization ? { Authorization: authorization } : {},
        signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
      },
    );
    if (!response.ok) {
      throw new Error(`Nutrition service answered ${String(response.status)}`);
    }
  }
}
