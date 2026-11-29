export const SERVICE_AUTH_MODES = ['google', 'none'] as const;
export type ServiceAuthMode = (typeof SERVICE_AUTH_MODES)[number];

export const SERVICE_TOKEN_PROVIDER = Symbol('SERVICE_TOKEN_PROVIDER');
