import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/auth.types';
import { AccountDeletionService } from './account-deletion.service';
import { AccountEraser } from './account-eraser';

const user: AuthUser = {
  id: 'user-1',
  email: 'Serhii@Example.com',
  name: null,
};

describe('AccountDeletionService', () => {
  const calls: string[] = [];
  const verify = vi.fn();
  const discard = vi.fn();
  const removeUserData = vi.fn();
  const removeFiles = vi.fn();
  const erase = vi.fn();
  const deleteSignIn = vi.fn();
  let service: AccountDeletionService;

  function record(name: string): () => Promise<void> {
    return () => {
      calls.push(name);
      return Promise.resolve();
    };
  }

  beforeEach(() => {
    calls.length = 0;
    verify.mockReset().mockImplementation(() => {
      calls.push('verify');
      return Promise.resolve();
    });
    discard.mockReset().mockImplementation(() => {
      calls.push('discard');
      return Promise.resolve();
    });
    removeUserData.mockReset().mockImplementation(record('nutrition'));
    removeFiles.mockReset().mockImplementation(record('media'));
    erase.mockReset().mockImplementation(record('erase'));
    deleteSignIn.mockReset().mockImplementation(record('sign-in'));
    service = new AccountDeletionService(
      { verify, discard } as never,
      new AccountEraser(
        { removeAllOf: removeFiles } as never,
        { erase } as never,
        { removeUserData },
        { deleteUser: deleteSignIn },
      ),
    );
  });

  it('checks the code first, deletes the sign-in account last and discards the code at the end', async () => {
    await service.remove(user, '123456');

    expect(calls).toEqual([
      'verify',
      'nutrition',
      'media',
      'erase',
      'sign-in',
      'discard',
    ]);
  });

  it('removes the data of the right user everywhere', async () => {
    await service.remove(user, '123456');

    expect(verify).toHaveBeenCalledWith('user-1', '123456');
    expect(removeUserData).toHaveBeenCalledWith('user-1');
    expect(removeFiles).toHaveBeenCalledWith('user-1');
    expect(erase).toHaveBeenCalledWith({
      userId: 'user-1',
      email: 'Serhii@Example.com',
    });
    expect(deleteSignIn).toHaveBeenCalledWith('user-1');
  });

  it('deletes nothing when the code is wrong', async () => {
    verify.mockRejectedValue(new Error('wrong'));

    await expect(service.remove(user, '000000')).rejects.toThrow('wrong');
    expect(removeUserData).not.toHaveBeenCalled();
    expect(erase).not.toHaveBeenCalled();
    expect(deleteSignIn).not.toHaveBeenCalled();
  });

  it.each([
    ['nutrition data', removeUserData, ['removeFiles', 'erase', 'signIn']],
    ['media files', removeFiles, ['erase', 'signIn']],
    ['account data', erase, ['signIn']],
    ['sign-in account', deleteSignIn, []],
  ])(
    'stops at the failed step (%s) and keeps the code for a retry',
    async (_name, failing, skipped) => {
      failing.mockRejectedValue(new Error('down'));

      await expect(service.remove(user, '123456')).rejects.toMatchObject({
        response: { code: 'ACCOUNT_DELETION_FAILED' },
      });
      expect(discard).not.toHaveBeenCalled();
      const untouched = {
        removeFiles,
        erase,
        signIn: deleteSignIn,
      };
      for (const key of skipped) {
        expect(untouched[key as keyof typeof untouched]).not.toHaveBeenCalled();
      }
    },
  );

  it('keeps the Neon account while an earlier step fails, so the user can sign in and retry', async () => {
    removeFiles.mockRejectedValue(new Error('cloudinary is down'));

    await service.remove(user, '123456').catch(() => undefined);

    expect(deleteSignIn).not.toHaveBeenCalled();
  });

  it('still succeeds when the used code cannot be discarded', async () => {
    discard.mockRejectedValue(new Error('db'));

    await expect(service.remove(user, '123456')).resolves.toBeUndefined();
  });
});
