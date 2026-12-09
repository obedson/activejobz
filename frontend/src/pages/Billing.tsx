import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Alert from '../components/Alert';
import ConfirmModal from '../components/ConfirmModal';
import ErrorState from '../components/ErrorState';
import Icon from '../components/Icon';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { api, formatApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { PlanSlug, SubscriptionPlan, UserSubscriptionView } from '../lib/types';
import { usePageTitle } from '../lib/useTitle';
import { cx, formatDate } from '../lib/utils';

function formatPrice(kobo: number, currency: string): string {
  if (kobo <= 0) return 'Free';
  const major = kobo / 100;
  try {
    return `${new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(major)} / month`;
  } catch {
    return `${currency} ${major.toLocaleString()} / month`;
  }
}

export default function Billing() {
  usePageTitle('Plans & Billing');
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subscription, setSubscription] = useState<UserSubscriptionView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyPlan, setBusyPlan] = useState<PlanSlug | null>(null);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const planData = await api<{ plans: SubscriptionPlan[] }>('/billing/plans');
      setPlans(planData.plans);

      if (user?.role === 'job_seeker') {
        const subData = await api<{ subscription: UserSubscriptionView }>('/billing/subscription');
        setSubscription(subData.subscription);
      } else {
        setSubscription(null);
      }
    } catch (err) {
      setError(formatApiError(err, 'Failed to load plans'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const reference = searchParams.get('reference') || searchParams.get('trxref');
    if (!reference || user?.role !== 'job_seeker') return;

    let cancelled = false;
    async function verify(): Promise<void> {
      try {
        const res = await api<{ subscription: UserSubscriptionView }>('/billing/verify', {
          method: 'POST',
          body: { reference },
        });
        if (cancelled) return;
        setSubscription(res.subscription);
        setNotice(`Payment verified! You are now on the ${res.subscription.planName} plan.`);
        setSearchParams({}, { replace: true });
      } catch (err) {
        if (!cancelled) setError(formatApiError(err, 'Could not verify Paystack payment'));
      }
    }
    void verify();
    return () => {
      cancelled = true;
    };
  }, [searchParams, setSearchParams, user]);

  const startUpgrade = async (planSlug: 'pro' | 'premium') => {
    if (!user) {
      navigate('/login', { state: { from: '/billing' } });
      return;
    }
    if (user.role !== 'job_seeker') {
      setError('Subscription tiers apply to job seeker accounts.');
      return;
    }
    setBusyPlan(planSlug);
    setError(null);
    setNotice(null);
    try {
      const callbackUrl = `${window.location.origin}/billing`;
      const res = await api<{ authorizationUrl: string }>('/billing/checkout', {
        method: 'POST',
        body: { planSlug, callbackUrl },
      });
      window.location.assign(res.authorizationUrl);
    } catch (err) {
      setError(formatApiError(err, 'Could not start Paystack checkout'));
      setBusyPlan(null);
    }
  };

  const downgradeToFree = async () => {
    setBusyPlan('free');
    setError(null);
    setNotice(null);
    try {
      const res = await api<{ subscription: UserSubscriptionView }>('/billing/cancel', { method: 'POST' });
      setSubscription(res.subscription);
      setConfirmCancel(false);
      setNotice('Your plan has been downgraded to Free (Company Tracker).');
    } catch (err) {
      setError(formatApiError(err, 'Could not downgrade plan'));
    } finally {
      setBusyPlan(null);
    }
  };

  if (loading) return <Spinner full />;
  if (error && plans.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ErrorState message={error} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Plans & Billing"
        subtitle="Upgrade your AI job discovery reach with Paystack. Downgrade to Free anytime."
        actions={
          user?.role === 'job_seeker' ? (
            <Link to="/discover" className="btn-secondary">Back to AI Job Search</Link>
          ) : undefined
        }
      />

      {notice && <Alert variant="success">{notice}</Alert>}
      {error && <Alert variant="error">{error}</Alert>}

      {subscription && (
        <div className="card p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">Current subscription</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-on-surface">{subscription.planName}</h2>
                <span className="badge bg-primary-fixed text-on-primary-fixed uppercase">
                  <Icon name="verified" className="text-[13px]" filled />
                  {subscription.planSlug}
                </span>
              </div>
              <p className="mt-1.5 text-xs text-on-surface-variant tabular-nums">
                Tracked companies: {subscription.usage.followedCompanies}
                {subscription.limits.maxFollowedCompanies != null ? ` / ${subscription.limits.maxFollowedCompanies}` : ' (unlimited)'}
                {' · '}
                Refreshes today: {subscription.usage.todayTrackerRefreshes} / {subscription.limits.dailyRefreshLimit}
                {subscription.currentPeriodEnd ? ` · Renews ${formatDate(subscription.currentPeriodEnd)}` : ''}
              </p>
            </div>
            {subscription.planSlug !== 'free' && (
              <button
                type="button"
                className="btn-secondary"
                disabled={busyPlan !== null}
                onClick={() => setConfirmCancel(true)}
              >
                Downgrade to Free
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = subscription?.planSlug === plan.slug;
          const isHighlighted = plan.slug === 'pro';
          return (
            <div
              key={plan.slug}
              className={cx(
                'card flex flex-col justify-between p-6 transition-shadow hover:shadow-elevated',
                isHighlighted && 'border-primary ring-2 ring-primary-fixed',
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-on-surface">{plan.name}</h3>
                  {isCurrent ? (
                    <span className="badge bg-tertiary-fixed/50 text-on-tertiary-fixed-variant">Current</span>
                  ) : isHighlighted ? (
                    <span className="badge bg-primary-fixed text-on-primary-fixed">Popular</span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-on-surface-variant">{plan.tagline}</p>
                <p className="mt-4 font-display text-2xl font-extrabold text-on-surface tabular-nums">
                  {formatPrice(plan.priceKobo, plan.currency)}
                </p>
                <ul className="mt-5 space-y-2.5 text-sm text-on-surface">
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Icon name="check_circle" className="mt-0.5 shrink-0 text-[17px] text-tertiary" filled />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6">
                {plan.slug === 'free' ? (
                  isCurrent ? (
                    <button type="button" disabled className="btn-secondary w-full">Active plan</button>
                  ) : subscription ? (
                    <button
                      type="button"
                      className="btn-secondary w-full"
                      disabled={busyPlan !== null}
                      onClick={() => setConfirmCancel(true)}
                    >
                      Switch to Free
                    </button>
                  ) : (
                    <Link to="/register?role=job_seeker" className="btn-secondary w-full text-center">
                      Start free
                    </Link>
                  )
                ) : isCurrent ? (
                  <button type="button" disabled className="btn-secondary w-full">Current plan</button>
                ) : (
                  <button
                    type="button"
                    className="btn-primary w-full"
                    disabled={busyPlan !== null}
                    onClick={() => void startUpgrade(plan.slug as 'pro' | 'premium')}
                  >
                    {busyPlan === plan.slug ? 'Redirecting to Paystack...' : `Upgrade to ${plan.name}`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmModal
        open={confirmCancel}
        title="Downgrade to Free plan"
        message="You will immediately return to the Free (Company Tracker) tier (up to 10 companies, 5 weekly teaser searches). Proceed?"
        confirmLabel="Downgrade to Free"
        busy={busyPlan === 'free'}
        onConfirm={() => void downgradeToFree()}
        onCancel={() => setConfirmCancel(false)}
      />
    </div>
  );
}
