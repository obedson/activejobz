import { FormEvent, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '../../components/Alert';
import GoogleSignInButton from '../../components/GoogleSignInButton';
import Icon from '../../components/Icon';
import { formatApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { ANALYTICS_EVENTS, trackAnalyticsEvent } from '../../lib/analytics';
import type { Role } from '../../lib/types';
import { usePageTitle } from '../../lib/useTitle';
import { cx } from '../../lib/utils';

export default function Register() {
  usePageTitle('Create account');
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [role, setRole] = useState<Role>(searchParams.get('role') === 'employer' ? 'employer' : 'job_seeker');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={user.role === 'employer' ? '/employer' : '/dashboard'} replace />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    if (role === 'employer' && !companyName.trim()) {
      setError('Company name is required for employer accounts');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        password,
        role,
        companyName: role === 'employer' ? companyName.trim() : undefined,
      });
      trackAnalyticsEvent(
        role === 'employer' ? ANALYTICS_EVENTS.EMPLOYER_REGISTERED : ANALYTICS_EVENTS.JOBSEEKER_REGISTERED,
        { role, source: 'email' },
      );
      navigate(role === 'employer' ? '/employer/company' : '/dashboard', { replace: true });
    } catch (err) {
      setError(formatApiError(err, 'Registration failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const roleCard = (value: Role, title: string, description: string, icon: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={role === value}
      onClick={() => setRole(value)}
      className={cx(
        'flex-1 rounded-xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container',
        role === value
          ? 'border-primary bg-primary-fixed/40 ring-2 ring-primary-fixed'
          : 'border-outline-variant bg-surface-container-lowest hover:border-outline',
      )}
    >
      <div className="flex items-center gap-2">
        <Icon name={icon} className={cx('text-[20px]', role === value ? 'text-primary' : 'text-on-surface-variant')} />
        <span className="font-display font-semibold text-on-surface">{title}</span>
      </div>
      <span className="mt-1.5 block text-xs text-on-surface-variant">{description}</span>
    </button>
  );

  return (
    <div className="mx-auto flex max-w-2xl flex-col px-4 py-12">
      <div className="card p-7">
        <h1 className="font-display text-2xl font-bold text-on-surface">Create your account</h1>
        <p className="mt-1 text-sm text-on-surface-variant">Tell us how you want to use Active Jobz.</p>

        {error && <div className="mt-4"><Alert variant="error">{error}</Alert></div>}

        <div className="mt-6">
          <GoogleSignInButton role={role} label="Sign up with Google" />
        </div>

        <div className="mt-5 flex items-center gap-3 text-xs text-on-surface-variant">
          <span className="h-px flex-1 bg-outline-variant"></span>
          <span>or sign up with email</span>
          <span className="h-px flex-1 bg-outline-variant"></span>
        </div>

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row" role="radiogroup" aria-label="Account role">
            {roleCard('job_seeker', 'Job seeker', 'Build a profile, upload a CV, use AI job search and apply.', 'person_search')}
            {roleCard('employer', 'Employer', 'Post jobs and manage your hiring pipeline.', 'business_center')}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="firstName">First name</label>
              <input
                id="firstName"
                className="input"
                required
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
              />
            </div>
            <div>
              <label className="label" htmlFor="lastName">Last name</label>
              <input
                id="lastName"
                className="input"
                required
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
              />
            </div>
          </div>

          {role === 'employer' && (
            <div>
              <label className="label" htmlFor="companyName">Company name</label>
              <input
                id="companyName"
                className="input"
                required
                value={companyName}
                onChange={(event) => setCompanyName(event.target.value)}
              />
            </div>
          )}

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
            <label className="label" htmlFor="phone">Phone (optional)</label>
            <input
              id="phone"
              type="tel"
              className="input"
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="input"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <p className="mt-1 text-xs text-on-surface-variant">At least 8 characters.</p>
            </div>
            <div>
              <label className="label" htmlFor="confirm">Confirm password</label>
              <input
                id="confirm"
                type="password"
                className="input"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
              />
            </div>
          </div>

          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-on-surface-variant">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-primary hover:text-on-primary-fixed-variant">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
