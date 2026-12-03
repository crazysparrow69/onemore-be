import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { appError } from '../../common';
import { UsersService } from '../users';
import { SOCIAL_KEY } from './auth.constants';
import type { AuthRequest } from './auth.types';

@Injectable()
export class SocialAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isSocial = this.reflector.getAllAndOverride<boolean | undefined>(
      SOCIAL_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!isSocial) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest<AuthRequest>();
    if (!user) {
      throw appError('UNAUTHORIZED');
    }
    if (await this.users.isBlocked(user.id)) {
      throw appError('ACCOUNT_BLOCKED');
    }
    return true;
  }
}
