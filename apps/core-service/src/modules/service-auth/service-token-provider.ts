export type ServiceTokenProvider = {
  authorizationFor(audience: string): Promise<string | undefined>;
};
