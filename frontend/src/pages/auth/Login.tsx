import { FormEvent, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import Alert from '../../components/Alert';
import GoogleSignInButton from '../../components/GoogleSignInButton';
import { formatApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { usePageTitle } from '../../lib/useTitle';

export default function Login() {
  usePageTitle('Log in');
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={from ?? (user.role === 'employer' ? '/employer' : '/dashboard')} replace />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const loggedIn = await login(email.trim(), password);
      navigate(from ?? (loggedIn.role === 'employer' ? '/employer' : '/dashboard'), { replace: true });
    } catch (err) {
      setError(formatApiError(err, 'Login failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <div className="card p-7">
        <h1 className="font-display text-2xl font-bold text-on-surface">Welcome back</h1>
        <p className="mt-1 text-sm text-on-surface-variant">Log in to continue to Active Jobz.</p>

        {error && <div className="mt-4"><Alert variant="error">{error}</Alert></div>}

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className="input"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label className="label mb-0" htmlFor="password">Password</label>
              <Link to="/forgot-password" className="text-xs font-medium text-primary hover:text-on-primary-fixed-variant">
                Forgot password?
              </Link>
            </div>
            <input
              id="password"
              type="password"
              className="input mt-1.5"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting ? 'Logging in...' : 'Log in'}
          </button>
        </form>

        <div className="mt-6">
          <div className="flex items-center gap-3 text-xs text-on-surface-variant">
            <span className="h-px flex-1 bg-outline-variant"></span>
            <span>or</span>
            <span className="h-px flex-1 bg-outline-variant"></span>
          </div>
          <div className="mt-4">
            <GoogleSignInButton role="job_seeker" />
          </div>
        </div>

        <p className="mt-5 text-center text-sm text-on-surface-variant">
          New to Active Jobz?{' '}
          <Link to="/register" className="font-semibold text-primary hover:text-on-primary-fixed-variant">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
