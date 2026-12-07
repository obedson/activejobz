import { FormEvent, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import Alert from '../../components/Alert';
import { api, formatApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { usePageTitle } from '../../lib/useTitle';

export default function ForgotPassword() {
  usePageTitle('Forgot password');
  const { user } = useAuth();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [devResetPath, setDevResetPath] = useState<string | null>(null);

  if (user) {
    return <Navigate to={user.role === 'employer' ? '/employer' : '/dashboard'} replace />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setDevResetPath(null);
    setSubmitting(true);

    try {
      const data = await api<{ message: string; devResetUrl?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: { email: email.trim() },
      });
      setNotice(data.message);
      if (data.devResetUrl) {
        try {
          const parsed = new URL(data.devResetUrl);
          setDevResetPath(`${parsed.pathname}${parsed.search}`);
        } catch {
          setDevResetPath(data.devResetUrl);
        }
      }
    } catch (err) {
      setError(formatApiError(err, 'Could not process your request. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <div className="card p-7">
        <h1 className="font-display text-2xl font-bold text-on-surface">Reset your password</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Enter the email address associated with your account and we&apos;ll send you a reset link.
        </p>

        {error && (
          <div className="mt-4">
            <Alert variant="error">{error}</Alert>
          </div>
        )}
        {notice && (
          <div className="mt-4 space-y-3">
            <Alert variant="success">{notice}</Alert>
            {devResetPath && (
              <Alert variant="info">
                <div className="space-y-2">
                  <p className="font-medium">Development mode: email delivery is not configured.</p>
                  <Link
                    to={devResetPath}
                    className="inline-block font-semibold text-primary underline hover:text-on-primary-fixed-variant"
                  >
                    Continue to reset password
                  </Link>
                </div>
              </Alert>
            )}
          </div>
        )}

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="reset-email">
              Email
            </label>
            <input
              id="reset-email"
              type="email"
              className="input"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>

          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting ? 'Sending reset link...' : 'Send reset link'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-on-surface-variant">
          Remembered your password?{' '}
          <Link to="/login" className="font-semibold text-primary hover:text-on-primary-fixed-variant">
            Back to log in
          </Link>
        </p>
      </div>
    </div>
  );
}
