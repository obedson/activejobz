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
  password_hash: string | null;
  auth_provider?: string | null;
  google_id?: string | null;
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

export type AuthProvider = 'local' | 'google';

export interface ProvisionOptions {
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  phone?: string | null;
  companyName?: string;
  provider?: AuthProvider;
  googleId?: string;
  passwordHash?: string | null;
}

async function provisionProfiles(
  conn: mysql.PoolConnection,
  userId: number,
  options: ProvisionOptions,
  firstName: string,
  lastName: string,
): Promise<void> {
  await conn.execute(
    'INSERT INTO user_security_state (user_id, token_valid_after) VALUES (?, UTC_TIMESTAMP())',
    [userId],
  );

  if (options.role === 'job_seeker') {
    await conn.execute('INSERT INTO job_seeker_profiles (user_id) VALUES (?)', [userId]);
    await conn.execute(
      "INSERT IGNORE INTO user_subscriptions (user_id, plan_slug, status) VALUES (?, 'free', 'active')",
      [userId],
    );
    return;
  }

  const companyName = options.companyName?.trim() || `${firstName} ${lastName}`.trim();
  const companySlug = await generateUniqueCompanySlug(conn, companyName, userId);
  await conn.execute(
    'INSERT INTO employer_profiles (user_id, company_name, company_slug) VALUES (?, ?, ?)',
    [userId, companyName, companySlug],
  );
}

/**
 * Create a user plus its role-scoped profile in one transaction. Shared by the
 * email/password registration and the Google finalize step so both paths
 * provision identical rows.
 */
export async function provisionUser(options: ProvisionOptions): Promise<number> {
  const provider = options.provider ?? 'local';
  const firstName = options.firstName.trim() || 'Google';
  const lastName = options.lastName.trim() || 'User';
  const passwordHash = provider === 'local' ? (options.passwordHash ?? null) : null;

  try {
    return await transaction(async (conn) => {
      const [result] = await conn.execute<mysql.ResultSetHeader>(
        `INSERT INTO users (email, password_hash, role, first_name, last_name, phone, auth_provider, google_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          options.email,
          passwordHash,
          options.role,
          firstName,
          lastName,
          options.phone ?? null,
          provider,
          options.googleId ?? null,
        ],
      );
      const createdId = Number(result.insertId);
      await provisionProfiles(conn, createdId, options, firstName, lastName);
      return createdId;
    });
  } catch (err) {
    if (typeof err === 'object' && err !== null && (err as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw ApiError.conflict('An account with this email already exists');
    }
    throw err;
  }
}

export async function register(input: RegisterInput): Promise<{ user: SafeUser; token: string }> {
  const existing = await query<Pick<UserRow, 'id'>>('SELECT id FROM users WHERE email = ?', [input.email]);
  if (existing.length > 0) {
    throw ApiError.conflict('An account with this email already exists');
  }

  const hash = await bcrypt.hash(input.password, env.bcryptRounds);
  const userId = await provisionUser({
    email: input.email,
    role: input.role,
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone ?? null,
    companyName: input.companyName,
    provider: 'local',
    passwordHash: hash,
  });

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

const SOCIAL_ONLY_MARKERS = new Set(['!', 'google', 'google-oauth', 'oauth']);

export function hasPassword(row: Pick<UserRow, 'password_hash' | 'auth_provider'>): row is { password_hash: string } {
  const hash = row.password_hash;
  if (!hash) return false;
  if (row.auth_provider === 'google') return false;
  return !SOCIAL_ONLY_MARKERS.has(hash);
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
  if (!hasPassword(row)) {
    throw ApiError.unauthorized('This account uses Google sign-in. Please continue with Google.');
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

export interface GoogleIdentity {
  googleId: string;
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
}

export interface ExistingUserMeta {
  id: number;
  role: Role;
  first_name: string;
  last_name: string;
  phone: string | null;
  auth_provider: string | null;
  google_id: string | null;
  is_active: number;
}

export async function findByEmail(email: string): Promise<SafeUser | null> {
  const rows = await query<ExistingUserMeta>('SELECT * FROM users WHERE email = ?', [email]);
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email,
    role: row.role,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
  };
}

/**
 * Attach a Google identity to an existing account. Used when a Google sign-in
 * matches an email that already exists: the Google account is verified, so the
 * linkage is safe and no duplicate account is created.
 */
export async function linkGoogleAccount(userId: number, googleId: string): Promise<SafeUser> {
  await execute('UPDATE users SET auth_provider = ?, google_id = ? WHERE id = ?', [
    'google',
    googleId,
    userId,
  ]);
  const user = await getById(userId);
  return user;
}

export function toSafeUserFromMeta(row: ExistingUserMeta, email: string): SafeUser {
  return {
    id: row.id,
    email,
    role: row.role,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
  };
}
export async function changePassword(userId: number, input: ChangePasswordInput): Promise<string> {
  const rows = await query<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
  const row = rows[0];
  if (!row) throw ApiError.notFound('User not found');

  if (!hasPassword(row)) {
    throw ApiError.badRequest('Google-linked accounts do not have a password to change.');
  }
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
