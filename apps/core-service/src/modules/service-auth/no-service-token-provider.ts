import type { ServiceTokenProvider } from './service-token-provider';

export class NoServiceTokenProvider implements ServiceTokenProvider {
  authorizationFor(): Promise<undefined> {
    return Promise.resolve(undefined);
  }
}
