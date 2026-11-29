import { OAuth2Client } from 'google-auth-library';
import type { IdTokenVerifier, ServiceIdentity } from './id-token-verifier';

export class GoogleIdTokenVerifier implements IdTokenVerifier {
  constructor(private readonly client: OAuth2Client = new OAuth2Client()) {}

  async verify(token: string, audience: string): Promise<ServiceIdentity> {
    const ticket = await this.client.verifyIdToken({
      idToken: token,
      audience,
    });
    const payload = ticket.getPayload();
    if (!payload?.email) {
      throw new Error('The token has no email');
    }
    return {
      email: payload.email.toLowerCase(),
      emailVerified: payload.email_verified === true,
    };
  }
}
