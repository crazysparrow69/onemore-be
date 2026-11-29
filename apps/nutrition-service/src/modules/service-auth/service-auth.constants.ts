export const SERVICE_AUTH_MODES = ['google', 'none'] as const;
export type ServiceAuthMode = (typeof SERVICE_AUTH_MODES)[number];

export const ID_TOKEN_VERIFIER = Symbol('ID_TOKEN_VERIFIER');

export const BEARER_PREFIX = 'Bearer ';
