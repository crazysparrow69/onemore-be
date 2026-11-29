export type ServiceIdentity = {
  email: string;
  emailVerified: boolean;
};

export type IdTokenVerifier = {
  verify(token: string, audience: string): Promise<ServiceIdentity>;
};
