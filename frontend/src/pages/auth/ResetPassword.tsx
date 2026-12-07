import { FormEvent, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import Spinner from '../../components/Spinner';
import { api, formatApiError } from '../../lib/api';
import { usePageTitle } from '../../lib/useTitle';

export default function ResetPassword() {
  usePageTitle('Choose a new password');
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token')?.trim() ?? '';

  const [checking, setChecking] = useState(Boolean(token));
  const [tokenError, setTokenError] = useState<string | null>(
    token ? null : 'This password reset link is missing a token. Please request a new one.',
  );
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setChecking(true);
    setTokenError(null);

    api<{ valid: boolean }>('/auth/reset-password/verify', {
      method: 'POST',
      body: { token },
    })
      .catch((err: unknown) => {
        if (!cancelled) {
          setTokenError(formatApiError(err, 'This password reset link is invalid or has expired.'));
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      const data = await api<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword },
      });
      setDone(data.message);
    } catch (err) {
      setError(formatApiError(err, 'Could not reset your password. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <div className="card p-7">
        <h1 className="font-display text-2xl font-bold text-on-surface">Set a new password</h1>

        {checking ? (
          <div className="mt-6 flex flex-col items-center gap-3 py-4 text-center">
            <Spinner />
            <p className="text-sm text-on-surface-variant">Verifying your reset link…</p>
          </div>
        ) : done ? (
          <div className="mt-5 space-y-5">
            <Alert variant="success">{done}</Alert>
            <Link to="/login" className="btn-primary block w-full text-center">
              Log in with new password
            </Link>
          </div>
        ) : tokenError ? (
          <div className="mt-5 space-y-5">
            <Alert variant="error">{tokenError}</Alert>
            <Link to="/forgot-password" className="btn-primary block w-full text-center">
              Request a new reset link
            </Link>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-on-surface-variant">
              Choose a strong password of at least 8 characters.
            </p>

            {error && (
              <div className="mt-4">
                <Alert variant="error">{error}</Alert>
              </div>
            )}

            <form onSubmit={submit} className="mt-6 space-y-4">
              <div>
                <label className="label" htmlFor="new-password">
                  New password
                </label>
                <input
                  id="new-password"
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
                <p className="mt-1 text-xs text-on-surface-variant">At least 8 characters.</p>
              </div>

              <div>
                <label className="label" htmlFor="confirm-password">
                  Confirm new password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  className="input"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                />
              </div>

              <button type="submit" className="btn-primary w-full" disabled={submitting}>
                {submitting ? 'Updating password...' : 'Update password'}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
