import { OAuth2Client } from 'google-auth-library';
import type { Role } from '../../middleware/auth.js';
import { signPendingGoogleToken, signToken, verifyPendingGoogleToken, type AuthUser } from '../../middleware/auth.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import type { SafeUser } from './auth.service.js';
import {
  findByEmail,
  getById,
  linkGoogleAccount,
  provisionUser,
  toSafeUserFromMeta,
  type ExistingUserMeta,
  type GoogleIdentity,
} from './auth.service.js';
import { query } from '../../config/db.js';
import type { GoogleAuthInput, GoogleFinalizeInput } from './auth.schemas.js';

let oauthClient: OAuth2Client | null = null;
let oauthClientKey = '';

function getClient(): OAuth2Client {
  if (!env.google.clientId) {
    throw new ApiError(503, 'Google sign-in is not configured on this server');
  }
  const key = `${env.google.clientId}:${env.google.clientSecret}`;
  if (!oauthClient || oauthClientKey !== key) {
    oauthClient = new OAuth2Client(env.google.clientId, env.google.clientSecret || undefined);
    oauthClientKey = key;
  }
  return oauthClient;
}

interface GooglePayloadLike {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  given_name?: string;
  family_name?: string;
  name?: string;
  picture?: string;
}

function normalizeGooglePayload(payload: GooglePayloadLike | undefined): GoogleIdentity {
  if (!payload || !payload.sub || !payload.email) {
    throw ApiError.unauthorized('Google sign-in could not be verified. Please try again.');
  }
  if (payload.email_verified !== true) {
    throw ApiError.unauthorized('Your Google email address is not verified.');
  }
  const given = typeof payload.given_name === 'string' ? payload.given_name : '';
  const family = typeof payload.family_name === 'string' ? payload.family_name : '';
  const fullName = typeof payload.name === 'string' ? payload.name : '';
  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: true,
    firstName: given || fullName.split(' ')[0] || 'Google',
    lastName: family || fullName.split(' ').slice(1).join(' ') || 'User',
    avatarUrl: typeof payload.picture === 'string' ? payload.picture : null,
  };
}

/**
 * Verify a Google Identity Services credential (an OpenID Connect id_token) and
 * return the normalized identity. Throws 401 on any verification failure.
 */
export async function verifyGoogleCredential(credential: string): Promise<GoogleIdentity> {
  const client = getClient();
  let payload: GooglePayloadLike | undefined;
  try {
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: env.google.clientId,
    });
    payload = ticket.getPayload() as GooglePayloadLike | undefined;
  } catch {
    throw ApiError.unauthorized('Google sign-in could not be verified. Please try again.');
  }
  return normalizeGooglePayload(payload);
}

/**
 * Exchange an OAuth2 authorization code (from GIS initCodeClient popup flow)
 * for tokens using the client secret, then verify the returned identity.
 */
export async function verifyGoogleCode(code: string): Promise<GoogleIdentity> {
  if (!env.google.clientId || !env.google.clientSecret) {
    throw new ApiError(503, 'Google sign-in is not configured on this server');
  }
  const client = getClient();
  let idToken: string | null | undefined;
  let accessToken: string | null | undefined;
  try {
    const { tokens } = await client.getToken({ code, redirect_uri: 'postmessage' });
    idToken = tokens.id_token;
    accessToken = tokens.access_token;
  } catch {
    throw ApiError.unauthorized('Google sign-in could not be verified. Please try again.');
  }

  if (idToken) {
    return verifyGoogleCredential(idToken);
  }
  if (!accessToken) {
    throw ApiError.unauthorized('Google sign-in could not be verified. Please try again.');
  }

  const res = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw ApiError.unauthorized('Google sign-in could not be verified. Please try again.');
  }
  const userInfo = (await res.json()) as GooglePayloadLike;
  return normalizeGooglePayload(userInfo);
}

function sessionFor(user: SafeUser): { user: SafeUser; token: string } {
  const authUser: AuthUser = { id: user.id, email: user.email, role: user.role };
  return { user, token: signToken(authUser) };
}

export interface GoogleAuthResult {
  user: SafeUser;
  token: string;
  isNewAccount: boolean;
}

/**
 * Resolve a verified Google identity to a Hotbox/Active Jobz session. Existing
 * users are signed in (and linked on first Google use); brand-new emails return
 * a short-lived pending token so the client can collect an account role before
 * the user row is created.
 */
export async function signInWithGoogle(input: GoogleAuthInput): Promise<GoogleAuthResult> {
  const identity = input.code
    ? await verifyGoogleCode(input.code)
    : await verifyGoogleCredential(input.credential ?? '');

  const existing = await query<ExistingUserMeta>('SELECT * FROM users WHERE email = ?', [identity.email]);
  const row = existing[0];
  if (row) {
    if (Number(row.is_active) !== 1) {
      throw ApiError.forbidden('This account has been disabled');
    }
    const user = row.google_id
      ? toSafeUserFromMeta(row, identity.email)
      : await linkGoogleAccount(row.id, identity.googleId);
    return { ...sessionFor(user), isNewAccount: false };
  }

  const pendingToken = signPendingGoogleToken(
    {
      kind: 'google_pending',
      sub: identity.googleId,
      email: identity.email,
      given_name: identity.firstName,
      family_name: identity.lastName,
      picture: identity.avatarUrl ?? undefined,
    },
    env.google.pendingTokenTtl,
  );

  return {
    user: {
      id: 0,
      email: identity.email,
      role: input.role ?? 'job_seeker',
      firstName: identity.firstName,
      lastName: identity.lastName,
      phone: null,
    },
    token: pendingToken,
    isNewAccount: true,
  };
}

export async function finalizeGoogleAccount(input: GoogleFinalizeInput): Promise<{ user: SafeUser; token: string }> {
  const pending = verifyPendingGoogleToken(input.pendingToken);
  const role: Role = input.role;

  const existing = await findByEmail(pending.email);
  if (existing) {
    const user = await linkGoogleAccount(existing.id, pending.sub);
    return sessionFor(user);
  }

  const companyName = role === 'employer' ? input.companyName?.trim() || undefined : undefined;
  const userId = await provisionUser({
    email: pending.email,
    role,
    firstName: pending.given_name ?? pending.name ?? 'Google',
    lastName: pending.family_name ?? 'User',
    phone: null,
    companyName,
    provider: 'google',
    googleId: pending.sub,
  });

  const user = await getById(userId);
  return sessionFor(user);
}

export function isGoogleConfigured(): boolean {
  return Boolean(env.google.clientId && env.google.clientSecret);
}

export function googleConfig() {
  return {
    configured: isGoogleConfigured(),
    clientId: env.google.clientId || null,
    redirectUri: env.google.redirectUri || null,
  };
}
