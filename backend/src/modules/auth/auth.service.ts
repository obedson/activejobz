import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';
import { execute, query } from '../../config/db.js';
import { ApiError } from '../../utils/ApiError.js';
import { signToken, type AuthUser, type Role } from '../../middleware/auth.js';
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

export async function register(input: RegisterInput): Promise<{ user: SafeUser; token: string }> {
  const existing = await query<Pick<UserRow, 'id'>>('SELECT id FROM users WHERE email = ?', [input.email]);
  if (existing.length > 0) {
    throw ApiError.conflict('An account with this email already exists');
  }

  const hash = await bcrypt.hash(input.password, env.bcryptRounds);
  const result = await execute(
    'INSERT INTO users (email, password_hash, role, first_name, last_name, phone) VALUES (?, ?, ?, ?, ?, ?)',
    [input.email, hash, input.role, input.firstName, input.lastName, input.phone ?? null],
  );
  const userId = Number(result.insertId);

  if (input.role === 'job_seeker') {
    await execute('INSERT INTO job_seeker_profiles (user_id) VALUES (?)', [userId]);
  } else {
    await execute(
      'INSERT INTO employer_profiles (user_id, company_name) VALUES (?, ?)',
      [userId, input.companyName ?? null],
    );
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

export async function getById(userId: number): Promise<SafeUser> {
  const rows = await query<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
  const row = rows[0];
  if (!row) throw ApiError.notFound('User not found');
  return toSafeUser(row);
}

export async function changePassword(userId: number, input: ChangePasswordInput): Promise<void> {
  const rows = await query<UserRow>('SELECT * FROM users WHERE id = ?', [userId]);
  const row = rows[0];
  if (!row) throw ApiError.notFound('User not found');

  const matched = await bcrypt.compare(input.currentPassword, row.password_hash);
  if (!matched) {
    throw ApiError.badRequest('Current password is incorrect');
  }

  const hash = await bcrypt.hash(input.newPassword, env.bcryptRounds);
  await execute('UPDATE users SET password_hash = ? WHERE id = ?', [hash, userId]);
}