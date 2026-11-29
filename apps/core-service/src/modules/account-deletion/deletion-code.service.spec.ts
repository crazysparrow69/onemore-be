import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/auth.types';
import { MailDeliveryError, type MailMessage } from '../mail/mailer';
import { hashCode } from './deletion-code';
import { DeletionCodeService } from './deletion-code.service';

const user: AuthUser = {
  id: 'user-1',
  email: 'Serhii@Example.com',
  name: null,
};

describe('DeletionCodeService', () => {
  const issue = vi.fn();
  const spendAttempt = vi.fn();
  const refundAttempts = vi.fn();
  const stateOf = vi.fn();
  const remove = vi.fn();
  const localeFor = vi.fn();
  const send = vi.fn<(message: MailMessage) => Promise<void>>();
  let service: DeletionCodeService;

  beforeEach(() => {
    issue.mockReset().mockResolvedValue(true);
    spendAttempt.mockReset();
    refundAttempts.mockReset().mockResolvedValue(undefined);
    stateOf.mockReset();
    remove.mockReset().mockResolvedValue(undefined);
    localeFor.mockReset().mockResolvedValue('uk');
    send.mockReset().mockResolvedValue(undefined);
    service = new DeletionCodeService(
      { issue, spendAttempt, refundAttempts, stateOf, remove } as never,
      { localeFor } as never,
      { send },
    );
  });

  describe('send', () => {
    it('stores the hash of the code and emails the same code', async () => {
      await service.send(user);

      const stored = issue.mock.calls[0]?.[0] as {
        userId: string;
        codeHash: string;
        ttlMinutes: number;
        cooldownSeconds: number;
      };
      const message = send.mock.calls[0]?.[0];
      const code = /\b(\d{6})\b/.exec(message?.text ?? '')?.[1] ?? '';
      expect(code).toHaveLength(6);
      expect(stored.userId).toBe('user-1');
      expect(stored.codeHash).toBe(hashCode('user-1', code));
      expect(stored.ttlMinutes).toBe(15);
      expect(stored.cooldownSeconds).toBe(60);
    });

    it('writes to the lowercased address in the language of the user', async () => {
      await service.send(user);

      const message = send.mock.calls[0]?.[0];
      expect(localeFor).toHaveBeenCalledWith('user-1', 'serhii@example.com');
      expect(message?.to).toBe('serhii@example.com');
      expect(message?.subject).toContain('видалення акаунту');
      expect(message?.idempotencyKey).toMatch(/^account-deletion:/);
    });

    it('refuses to send again before the pause is over', async () => {
      issue.mockResolvedValue(false);

      await expect(service.send(user)).rejects.toMatchObject({
        response: { code: 'DELETION_CODE_TOO_SOON' },
      });
      expect(send).not.toHaveBeenCalled();
    });

    it('forgets the code when the email is not delivered, so the user can retry at once', async () => {
      send.mockRejectedValue(new MailDeliveryError(true, 503));

      await expect(service.send(user)).rejects.toMatchObject({
        response: { code: 'MAIL_DELIVERY_FAILED' },
      });
      expect(remove).toHaveBeenCalledWith('user-1');
    });
  });

  describe('verify', () => {
    it('accepts the right code and gives the attempt back', async () => {
      spendAttempt.mockResolvedValue(hashCode('user-1', '123456'));

      await expect(service.verify('user-1', '123456')).resolves.toBeUndefined();
      expect(refundAttempts).toHaveBeenCalledWith('user-1');
    });

    it('rejects a wrong code and keeps the spent attempt', async () => {
      spendAttempt.mockResolvedValue(hashCode('user-1', '123456'));

      await expect(service.verify('user-1', '654321')).rejects.toMatchObject({
        response: { code: 'DELETION_CODE_INVALID' },
      });
      expect(refundAttempts).not.toHaveBeenCalled();
    });

    it('says the code is invalid when none was requested', async () => {
      spendAttempt.mockResolvedValue(null);
      stateOf.mockResolvedValue(null);

      await expect(service.verify('user-1', '123456')).rejects.toMatchObject({
        response: { code: 'DELETION_CODE_INVALID' },
      });
    });

    it('says the code has expired', async () => {
      spendAttempt.mockResolvedValue(null);
      stateOf.mockResolvedValue({ attempts: 1, expired: true });

      await expect(service.verify('user-1', '123456')).rejects.toMatchObject({
        response: { code: 'DELETION_CODE_EXPIRED' },
      });
    });

    it('says the attempts are used up', async () => {
      spendAttempt.mockResolvedValue(null);
      stateOf.mockResolvedValue({ attempts: 5, expired: false });

      await expect(service.verify('user-1', '123456')).rejects.toMatchObject({
        response: { code: 'DELETION_CODE_ATTEMPTS_EXCEEDED' },
      });
    });

    it('asks for at most five attempts', async () => {
      spendAttempt.mockResolvedValue(null);
      stateOf.mockResolvedValue(null);

      await service.verify('user-1', '123456').catch(() => undefined);

      expect(spendAttempt).toHaveBeenCalledWith('user-1', 5);
    });
  });

  it('discards the code', async () => {
    await service.discard('user-1');

    expect(remove).toHaveBeenCalledWith('user-1');
  });
});
