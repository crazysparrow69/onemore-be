import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { appError } from '../../common/errors';
import type { Env } from '../../config/env';
import type { AuthRequest } from '../auth/auth.types';
import type { IdTokenVerifier } from './id-token-verifier';
import { BEARER_PREFIX, ID_TOKEN_VERIFIER } from './service-auth.constants';

@Injectable()
export class ServiceAuthGuard implements CanActivate {
  private readonly open: boolean;
  private readonly audience: string;
  private readonly callers: ReadonlySet<string>;

  constructor(
    @Inject(ID_TOKEN_VERIFIER) private readonly verifier: IdTokenVerifier,
    config: ConfigService<Env, true>,
  ) {
    this.open = config.get('SERVICE_AUTH', { infer: true }) === 'none';
    this.audience = config.get('SERVICE_AUTH_AUDIENCE', { infer: true });
    this.callers = new Set(
      config
        .get('SERVICE_AUTH_CALLERS', { infer: true })
        .map((email) => email.toLowerCase()),
    );
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.open) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const token = bearerToken(request.header('authorization'));
    if (!token) {
      throw appError('UNAUTHORIZED');
    }
    const caller = await this.verifier
      .verify(token, this.audience)
      .catch(() => {
        throw appError('FORBIDDEN');
      });
    if (!caller.emailVerified || !this.callers.has(caller.email)) {
      throw appError('FORBIDDEN');
    }
    return true;
  }
}

function bearerToken(header: string | undefined): string | undefined {
  if (!header?.startsWith(BEARER_PREFIX)) {
    return undefined;
  }
  return header.slice(BEARER_PREFIX.length).trim() || undefined;
}
