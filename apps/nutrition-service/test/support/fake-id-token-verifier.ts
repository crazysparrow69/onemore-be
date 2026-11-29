import type {
  IdTokenVerifier,
  ServiceIdentity,
} from '../../src/modules/service-auth/id-token-verifier';

type TokenParts = {
  email: string;
  audience: string;
  emailVerified?: boolean;
};

export function fakeIdToken(parts: TokenParts): string {
  return `fake.${Buffer.from(JSON.stringify(parts)).toString('base64url')}`;
}

export class FakeIdTokenVerifier implements IdTokenVerifier {
  verify(token: string, audience: string): Promise<ServiceIdentity> {
    const [prefix, encoded] = token.split('.');
    if (prefix !== 'fake' || !encoded) {
      return Promise.reject(new Error('malformed token'));
    }
    const parts = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as TokenParts;
    if (parts.audience !== audience) {
      return Promise.reject(new Error('wrong audience'));
    }
    return Promise.resolve({
      email: parts.email,
      emailVerified: parts.emailVerified ?? true,
    });
  }
}
