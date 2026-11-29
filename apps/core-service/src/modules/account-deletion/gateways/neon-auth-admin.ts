import {
  GATEWAY_TIMEOUT_MS,
  NEON_API_ORIGIN,
  NOT_FOUND_STATUS,
} from '../account-deletion.constants';
import type { AuthAdmin } from './auth-admin';

export type NeonAuthAdminOptions = {
  apiKey: string;
  projectId: string;
  branchId: string;
  fetch?: typeof fetch;
};

export class NeonAuthAdmin implements AuthAdmin {
  private readonly request: typeof fetch;

  constructor(private readonly options: NeonAuthAdminOptions) {
    this.request = options.fetch ?? fetch;
  }

  async deleteUser(userId: string): Promise<void> {
    const { projectId, branchId, apiKey } = this.options;
    const url = `${NEON_API_ORIGIN}/projects/${encodeURIComponent(projectId)}/branches/${encodeURIComponent(branchId)}/auth/users/${encodeURIComponent(userId)}`;
    const response = await this.request(url, {
      method: 'DELETE',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
    });
    if (response.ok || response.status === NOT_FOUND_STATUS) {
      return;
    }
    throw new Error(`Neon API answered ${String(response.status)}`);
  }
}
