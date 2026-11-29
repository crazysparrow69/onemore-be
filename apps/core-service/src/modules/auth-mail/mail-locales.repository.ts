import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DB } from '../../db/database.constants';
import type { Database } from '../../db/database.module';
import { toLocale, type Locale } from '../../db/schema/locales';
import { mailLocales } from '../../db/schema/mail-locales';

@Injectable()
export class MailLocalesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async find(email: string): Promise<Locale | null> {
    const [row] = await this.db
      .select({ language: mailLocales.language })
      .from(mailLocales)
      .where(eq(mailLocales.email, email))
      .limit(1);
    return row ? toLocale(row.language) : null;
  }

  async upsert(email: string, language: Locale): Promise<void> {
    await this.db
      .insert(mailLocales)
      .values({ email, language })
      .onConflictDoUpdate({
        target: mailLocales.email,
        set: { language, updatedAt: new Date() },
      });
  }
}
