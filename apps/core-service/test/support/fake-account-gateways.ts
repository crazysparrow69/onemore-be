import type { AuthAdmin } from '../../src/modules/account-deletion/gateways/auth-admin';
import type { NutritionData } from '../../src/modules/account-deletion/gateways/nutrition-data';
import type { Mailer, MailMessage } from '../../src/modules/mail/mailer';
import { MailDeliveryError } from '../../src/modules/mail/mailer';

export class FakeMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  failing = false;

  send(message: MailMessage): Promise<void> {
    if (this.failing) {
      return Promise.reject(new MailDeliveryError(true, 503));
    }
    this.sent.push(message);
    return Promise.resolve();
  }

  lastCode(): string {
    const text = this.sent.at(-1)?.text ?? '';
    return /\b(\d{6})\b/.exec(text)?.[1] ?? '';
  }
}

export class FakeNutritionData implements NutritionData {
  readonly removed: string[] = [];
  failing = false;

  removeUserData(userId: string): Promise<void> {
    if (this.failing) {
      return Promise.reject(new Error('nutrition is down'));
    }
    this.removed.push(userId);
    return Promise.resolve();
  }
}

export class FakeAuthAdmin implements AuthAdmin {
  readonly deleted: string[] = [];
  failing = false;

  deleteUser(userId: string): Promise<void> {
    if (this.failing) {
      return Promise.reject(new Error('neon is down'));
    }
    this.deleted.push(userId);
    return Promise.resolve();
  }
}
