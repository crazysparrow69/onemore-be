import { GoogleAuth } from 'google-auth-library';
import type { ServiceTokenProvider } from './service-token-provider';

export class GoogleServiceTokenProvider implements ServiceTokenProvider {
  constructor(private readonly auth: GoogleAuth = new GoogleAuth()) {}

  async authorizationFor(audience: string): Promise<string> {
    const client = await this.auth.getIdTokenClient(audience);
    const headers = await client.getRequestHeaders();
    const authorization = headers.get('authorization');
    if (!authorization) {
      throw new Error('Google returned no ID token');
    }
    return authorization;
  }
}
