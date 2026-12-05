import bcrypt from 'bcryptjs';
import type mysql from 'mysql2/promise';
import { execute, query, transaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { signToken, type AuthUser, type Role } from '../../middleware/auth.js';
import { ApiError } from '../../utils/ApiError.js';
import { slugify } from '../../utils/sql.js';
import type { ChangePasswordInput, LoginInput, RegisterInput } from './auth.schemas.js';

export interface SafeUser {
  id: number;
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  phone: string | null;
}

interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  role: Role;
  first_name: string;
  last_name: string;
  phone: string | null;
  is_active: number;
}

function toSafeUser(row: UserRow): SafeUser {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
  };
}

function toAuthUser(user: SafeUser): AuthUser {
  return { id: user.id, email: user.email, role: user.role };
}

async function generateUniqueCompanySlug(
  conn: mysql.PoolConnection,
  companyName: string | undefined,
  userId: number,
): Promise<string> {
  const base = slugify(companyName ?? '') || `company-${userId}`;
  let candidate = base;
  let suffix = 2;
  // Loop until an unused slug is found instead of counting LIKE matches.
  for (;;) {
    const [rows] = await conn.query<mysql.RowDataPacket[]>(
      'SELECT user_id FROM employer_profiles WHERE company_slug = ? LIMIT 1',
      [candidate],
    );
    if (rows.length === 0) return candidate;
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
}

export async function register(input: RegisterInput): Promise<{ user: SafeUser; token: string }> {
  const existing = await query<Pick<UserRow, 'id'>>('SELECT id FROM users WHERE email = ?', [input.email]);
  if (existing.length > 0) {
    throw ApiError.conflict('An account with this email already exists');
  }

  const hash = await bcrypt.hash(input.password, env.bcryptRounds);

  let userId: number;
  try {
    userId = await transaction(async (conn) => {
      const [result] = await conn.execute<mysql.ResultSetHeader>(
        'INSERT INTO users (email, password_hash, role, first_name, last_name, phone) VALUES (?, ?, ?, ?, ?, ?)',
        [input.email, hash, input.role, input.firstName, input.lastName, input.phone ?? null],
      );
      const createdId = Number(result.insertId);

      await conn.execute(
        'INSERT INTO user_security_state (user_id, token_valid_after) VALUES (?, UTC_TIMESTAMP())',
        [createdId],
      );

      if (input.role === 'job_seeker') {
        await conn.execute('INSERT INTO job_seeker_profiles (user_id) VALUES (?)', [createdId]);
        await conn.execute(
          "INSERT IGNORE INTO user_subscriptions (user_id, plan_slug, status) VALUES (?, 'free', 'active')",
          [createdId],
        );
      } else {
        const companyName = input.companyName?.trim() || `${input.firstName} ${input.lastName}`.trim();
        const companySlug = await generateUniqueCompanySlug(conn, companyName, createdId);
        await conn.execute(
          'INSERT INTO employer_profiles (user_id, company_name, company_slug) VALUES (?, ?, ?)',
          [createdId, companyName, companySlug],
        );
      }
      return createdId;
    });
  } catch (err) {
    if (typeof err === 'object' && err !== null && (err as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw ApiError.conflict('An account with this email already exists');
    }
    throw err;
  }

  const user: SafeUser = {
    id: userId,
    email: input.email,
    role: input.role,
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone ?? null,
  };

  return { user, token: signToken(toAuthUser(user)) };
}

export async function login(input: LoginInput): Promise<{ user: SafeUser; token: string }> {
  const rows = await query<UserRow>('SELECT * FROM users WHERE email = ?', [input.email]);
  const row = rows[0];
  if (!row) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  if (!row.is_active) {
    throw ApiError.forbidden('This account has been disabled');
  }
  const matched = await bcrypt.compare(input.password, row.password_hash);
  if (!matched) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const user = toSafeUser(row);
  return { user, token: signToken(toAuthUser(user)) };
}

export async function logout(userId: number): Promise<void> {
  await execute(
    `INSERT INTO user_security_state (user_id, token_valid_after)
     VALUES (?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 SECOND))
     ON DUPLICATE KEY UPDATE token_valid_after = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 1 SECOND)`,
    [userId],
  );
}

export async function getById(userId: number): Promise<SafeUser> {
  const rows = await query<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
  const row = rows[0];
  if (!row) throw ApiError.notFound('User not found');
  return toSafeUser(row);
}

export async function changePassword(userId: number, input: ChangePasswordInput): Promise<string> {
  const rows = await query<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
  const row = rows[0];
  if (!row) throw ApiError.notFound('User not found');

  const matched = await bcrypt.compare(input.currentPassword, row.password_hash);
  if (!matched) {
    throw ApiError.badRequest('Current password is incorrect');
  }

  const hash = await bcrypt.hash(input.newPassword, env.bcryptRounds);
  await transaction(async (conn) => {
    await conn.execute('UPDATE users SET password_hash = ? WHERE id = ?', [hash, userId]);
    await conn.execute(
      `INSERT INTO user_security_state (user_id, token_valid_after)
       VALUES (?, UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE token_valid_after = UTC_TIMESTAMP()`,
      [userId],
    );
  });

  const user = toSafeUser(row);
  return signToken(toAuthUser(user));
}
