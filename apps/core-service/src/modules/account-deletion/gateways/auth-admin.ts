export const AUTH_ADMIN = Symbol('AUTH_ADMIN');

export type AuthAdmin = {
  deleteUser(userId: string): Promise<void>;
};
