import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { uuidV7 } from '../common';
import { adminActions, users, type UserRole } from '../db/schema';

export type RoleChange = { id: string; role: UserRole; changed: boolean };

export async function setUserRole(
  connectionString: string,
  email: string,
  role: UserRole,
): Promise<RoleChange> {
  const pool = new Pool({ connectionString, max: 1 });
  try {
    return await drizzle(pool).transaction(async (tx) => {
      const [user] = await tx
        .select({
          id: users.id,
          nickname: users.nickname,
          role: users.role,
        })
        .from(users)
        .where(eq(sql`lower(${users.email})`, email.trim().toLowerCase()))
        .for('update')
        .limit(1);
      if (!user) {
        throw new Error(
          'No user with this email: they must sign in to the app once first',
        );
      }
      if (user.role === role) {
        return { id: user.id, role, changed: false };
      }
      await tx.update(users).set({ role }).where(eq(users.id, user.id));
      await tx.insert(adminActions).values({
        id: uuidV7(),
        adminId: null,
        action: 'role_change',
        targetType: 'user',
        targetId: user.id,
        targetLabel: user.nickname,
        note: `${user.role} -> ${role}`,
      });
      return { id: user.id, role, changed: true };
    });
  } finally {
    await pool.end();
  }
}
