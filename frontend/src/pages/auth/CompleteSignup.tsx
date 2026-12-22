import { FormEvent, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import Alert from '../../components/Alert';
import Icon from '../../components/Icon';
import { formatApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { ANALYTICS_EVENTS, trackAnalyticsEvent } from '../../lib/analytics';
import type { Role } from '../../lib/types';
import { usePageTitle } from '../../lib/useTitle';
import { cx } from '../../lib/utils';

export default function CompleteSignup() {
  usePageTitle('Finish your account');
  const { pendingGoogle, completeGoogleSignup } = useAuth();
  const navigate = useNavigate();
  const [role, setRole] = useState<Role>('job_seeker');
  const [companyName, setCompanyName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!pendingGoogle) {
    return <Navigate to="/login" replace />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (role === 'employer' && !companyName.trim()) {
      setError('Company name is required for employer accounts');
      return;
    }
    setSubmitting(true);
    try {
      await completeGoogleSignup(role, role === 'employer' ? companyName.trim() : undefined);
      trackAnalyticsEvent(
        role === 'employer' ? ANALYTICS_EVENTS.EMPLOYER_REGISTERED : ANALYTICS_EVENTS.JOBSEEKER_REGISTERED,
        { role, source: 'google' },
      );
      navigate(role === 'employer' ? '/employer/company' : '/dashboard', { replace: true });
    } catch (err) {
      setError(formatApiError(err, 'Could not finish setting up your account. Please try again.'));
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
        <h1 className="font-display text-2xl font-bold text-on-surface">Finish your account</h1>
        <p className="mt-1 text-sm text-on-surface-variant">
          Signed in as <span className="font-medium text-on-surface">{pendingGoogle.user.email}</span>. Tell us how you
          want to use Active Jobz.
        </p>

        {error && <div className="mt-4"><Alert variant="error">{error}</Alert></div>}

        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row" role="radiogroup" aria-label="Account role">
            {roleCard('job_seeker', 'Job seeker', 'Build a profile, upload a CV, use AI job search and apply.', 'person_search')}
            {roleCard('employer', 'Employer', 'Post jobs and manage your hiring pipeline.', 'business_center')}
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

          <button type="submit" className="btn-primary w-full" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
}
