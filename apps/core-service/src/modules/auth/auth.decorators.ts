import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { UserRole } from '../../db/schema';
import { appError } from '../../common';
import { IS_PUBLIC_KEY, ROLES_KEY, SOCIAL_KEY } from './auth.constants';
import type { AuthRequest, AuthUser } from './auth.types';

export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC_KEY, true);

export const Roles = (...roles: UserRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);

export const Social = (): MethodDecorator & ClassDecorator =>
  SetMetadata(SOCIAL_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => {
    const { user } = context.switchToHttp().getRequest<AuthRequest>();
    if (!user) {
      throw appError('UNAUTHORIZED');
    }
    return user;
  },
);
