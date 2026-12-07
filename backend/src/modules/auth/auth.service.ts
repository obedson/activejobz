import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type mysql from 'mysql2/promise';
import { execute, query, transaction } from '../../config/db.js';
import { env } from '../../config/env.js';
import { signToken, type AuthUser, type Role } from '../../middleware/auth.js';
import { ApiError } from '../../utils/ApiError.js';
import { isEmailConfigured, sendPasswordResetEmail } from '../../utils/mailer.js';
import { slugify } from '../../utils/sql.js';
import type { ChangePasswordInput, ForgotPasswordInput, LoginInput, RegisterInput, ResetPasswordInput } from './auth.schemas.js';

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
  await execute(
    "UPDATE users SET auth_provider = CASE WHEN password_hash IS NULL THEN 'google' ELSE auth_provider END, google_id = ? WHERE id = ?",
    [googleId, userId],
  );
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

const FORGOT_PASSWORD_MESSAGE =
  'If an account with that email exists, a password reset link has been sent.';

interface ResetTokenRow {
  token_id: number;
  user_id: number;
  email: string;
  is_active: number;
}

export function hashResetToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function findValidResetToken(rawToken: string): Promise<ResetTokenRow> {
  const tokenHash = hashResetToken(rawToken);
  const rows = await query<ResetTokenRow>(
    `SELECT prt.id AS token_id, prt.user_id, u.email, u.is_active
     FROM password_reset_tokens prt
     JOIN users u ON u.id = prt.user_id
     WHERE prt.token_hash = ?
       AND prt.used_at IS NULL
       AND prt.expires_at > UTC_TIMESTAMP()
     LIMIT 1`,
    [tokenHash],
  );
  const row = rows[0];
  if (!row || Number(row.is_active) !== 1) {
    throw ApiError.badRequest('This password reset link is invalid or has expired.');
  }
  return row;
}

export async function requestPasswordReset(
  input: ForgotPasswordInput,
): Promise<{ message: string; devResetUrl?: string }> {
  const rows = await query<Pick<UserRow, 'id' | 'email' | 'first_name' | 'is_active'>>(
    'SELECT id, email, first_name, is_active FROM users WHERE email = ? LIMIT 1',
    [input.email],
  );
  const row = rows[0];
  if (!row || Number(row.is_active) !== 1) {
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(rawToken);

  await transaction(async (conn) => {
    await conn.execute(
      'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL',
      [row.id],
    );
    await conn.execute(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE))`,
      [row.id, tokenHash, env.passwordReset.ttlMinutes],
    );
  });

  const baseUrl = env.clientUrl.replace(/\/+$/, '');
  const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

  // Always return the same generic message, even if the email provider fails, so
  // the endpoint cannot be used to enumerate registered addresses.
  try {
    await sendPasswordResetEmail({
      to: row.email,
      firstName: row.first_name,
      resetUrl,
      ttlMinutes: env.passwordReset.ttlMinutes,
    });
  } catch (error) {
    console.error('[auth] Failed to send password reset email:', error instanceof Error ? error.message : error);
    return { message: FORGOT_PASSWORD_MESSAGE };
  }

  if (env.nodeEnv === 'development' && !isEmailConfigured()) {
    return { message: FORGOT_PASSWORD_MESSAGE, devResetUrl: resetUrl };
  }
  return { message: FORGOT_PASSWORD_MESSAGE };
}

export async function verifyPasswordResetToken(token: string): Promise<{ valid: true }> {
  await findValidResetToken(token);
  return { valid: true };
}

export async function resetPassword(input: ResetPasswordInput): Promise<{ message: string }> {
  const row = await findValidResetToken(input.token);
  const hash = await bcrypt.hash(input.newPassword, env.bcryptRounds);

  await transaction(async (conn) => {
    const [claim] = await conn.execute<mysql.ResultSetHeader>(
      'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ? AND used_at IS NULL',
      [row.token_id],
    );
    if (claim.affectedRows !== 1) {
      throw ApiError.badRequest('This password reset link has already been used.');
    }
    await conn.execute(
      'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL',
      [row.user_id],
    );
    await conn.execute('UPDATE users SET password_hash = ? WHERE id = ?', [hash, row.user_id]);
    await conn.execute(
      `INSERT INTO user_security_state (user_id, token_valid_after)
       VALUES (?, UTC_TIMESTAMP())
       ON DUPLICATE KEY UPDATE token_valid_after = UTC_TIMESTAMP()`,
      [row.user_id],
    );
  });

  return { message: 'Password has been reset. You can now log in with your new password.' };
}
