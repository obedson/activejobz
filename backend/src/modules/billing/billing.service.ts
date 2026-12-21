import crypto from 'node:crypto';
import { execute, query } from '../../config/db.js';
import { env } from '../../config/env.js';
import { posthog, posthogLogger } from '../../config/posthog.js';
import { ApiError } from '../../utils/ApiError.js';
import type { CheckoutInput } from './billing.schemas.js';

type Row = Record<string, unknown>;

export type PlanSlug = 'free' | 'pro' | 'premium';

export interface SubscriptionPlan {
  slug: PlanSlug;
  name: string;
  tagline: string;
  priceKobo: number;
  currency: string;
  maxFollowedCompanies: number | null;
  weeklyMarketSearches: number | null;
  dailyRefreshLimit: number;
  features: string[];
}

export interface UserSubscriptionView {
  planSlug: PlanSlug;
  planName: string;
  status: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelledAt: string | null;
  limits: {
    maxFollowedCompanies: number | null;
    weeklyMarketSearches: number | null;
    dailyRefreshLimit: number;
    userDailyCapMicro: number;
  };
  usage: {
    followedCompanies: number;
    weeklyMarketSearchesUsed: number;
    todayTrackerRefreshes: number;
    todayMarketSearches: number;
    todayEstimatedCostMicro: number;
  };
}

function parseFeatures(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function assertPaystackConfigured(): string {
  if (!env.paystack.secretKey) {
    throw new ApiError(503, 'Billing is not configured. Set PAYSTACK_SECRET_KEY on the server.');
  }
  return env.paystack.secretKey;
}

function resolvePlanPriceKobo(slug: PlanSlug, dbPriceKobo: number): number {
  if (slug === 'pro') return env.paystack.proAmountKobo || dbPriceKobo;
  if (slug === 'premium') return env.paystack.premiumAmountKobo || dbPriceKobo;
  return 0;
}

function resolvePlanCode(slug: PlanSlug, dbCode: string | null): string | null {
  if (slug === 'pro' && env.paystack.proPlanCode) return env.paystack.proPlanCode;
  if (slug === 'premium' && env.paystack.premiumPlanCode) return env.paystack.premiumPlanCode;
  return dbCode;
}

export async function listPlans(): Promise<SubscriptionPlan[]> {
  const rows = await query<Row>(
    'SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY price_kobo ASC',
  );
  return rows.map((row) => {
    const slug = String(row.slug) as PlanSlug;
    return {
      slug,
      name: String(row.name),
      tagline: String(row.tagline),
      priceKobo: resolvePlanPriceKobo(slug, Number(row.price_kobo ?? 0)),
      currency: env.paystack.currency || String(row.currency ?? 'NGN'),
      maxFollowedCompanies: row.max_followed_companies == null ? null : Number(row.max_followed_companies),
      weeklyMarketSearches: row.weekly_market_searches == null ? null : Number(row.weekly_market_searches),
      dailyRefreshLimit: Number(row.daily_refresh_limit ?? 1),
      features: parseFeatures(row.features_json),
    };
  });
}

export async function getUserSubscription(userId: number): Promise<UserSubscriptionView> {
  await execute(
    "INSERT IGNORE INTO user_subscriptions (user_id, plan_slug, status) VALUES (?, 'free', 'active')",
    [userId],
  );

  const rows = await query<Row>(
    `SELECT s.*, p.name AS plan_name, p.max_followed_companies, p.weekly_market_searches, p.daily_refresh_limit
     FROM user_subscriptions s
     JOIN subscription_plans p ON p.slug = s.plan_slug
     WHERE s.user_id = ?
     LIMIT 1`,
    [userId],
  );
  const sub = rows[0];

  // Auto-downgrade expired paid subscriptions if past current_period_end
  let planSlug = (sub ? String(sub.plan_slug) : 'free') as PlanSlug;
  let status = sub ? String(sub.status) : 'active';
  if (
    planSlug !== 'free' &&
    sub?.current_period_end &&
    new Date(`${String(sub.current_period_end).replace(' ', 'T')}Z`).getTime() < Date.now() &&
    status === 'cancelled'
  ) {
    await execute("UPDATE user_subscriptions SET plan_slug = 'free', status = 'active' WHERE user_id = ?", [userId]);
    planSlug = 'free';
    status = 'active';
  }

  const [trackerRows, weeklyRows, todayRows] = await Promise.all([
    query<Row>('SELECT COUNT(*) AS total FROM company_trackers WHERE user_id = ?', [userId]),
    query<Row>(
      `SELECT COALESCE(SUM(market_searches), 0) AS weekly_searches
       FROM user_daily_usage
       WHERE user_id = ? AND usage_date >= DATE_SUB(UTC_DATE(), INTERVAL 6 DAY)`,
      [userId],
    ),
    query<Row>(
      `SELECT market_searches, tracker_refreshes, estimated_cost_micro
       FROM user_daily_usage
       WHERE user_id = ? AND usage_date = UTC_DATE()
       LIMIT 1`,
      [userId],
    ),
  ]);

  const plans = await listPlans();
  const activePlan = plans.find((p) => p.slug === planSlug) ?? plans[0];

  return {
    planSlug,
    planName: activePlan?.name ?? String(sub?.plan_name ?? 'Company Tracker'),
    status,
    currentPeriodStart: sub?.current_period_start ? String(sub.current_period_start) : null,
    currentPeriodEnd: sub?.current_period_end ? String(sub.current_period_end) : null,
    cancelledAt: sub?.cancelled_at ? String(sub.cancelled_at) : null,
    limits: {
      maxFollowedCompanies: activePlan?.maxFollowedCompanies ?? 10,
      weeklyMarketSearches: activePlan?.weeklyMarketSearches ?? 5,
      dailyRefreshLimit: activePlan?.dailyRefreshLimit ?? 1,
      userDailyCapMicro: env.treg.userDailyCapMicro,
    },
    usage: {
      followedCompanies: Number(trackerRows[0]?.total ?? 0),
      weeklyMarketSearchesUsed: Number(weeklyRows[0]?.weekly_searches ?? 0),
      todayTrackerRefreshes: Number(todayRows[0]?.tracker_refreshes ?? 0),
      todayMarketSearches: Number(todayRows[0]?.market_searches ?? 0),
      todayEstimatedCostMicro: Number(todayRows[0]?.estimated_cost_micro ?? 0),
    },
  };
}

async function paystackFetch<T>(path: string, init: RequestInit): Promise<T> {
  const secretKey = assertPaystackConfigured();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`https://api.paystack.co${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
      },
      signal: controller.signal,
    });
    const body = (await response.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T };
    if (!response.ok || body.status === false) {
      throw new ApiError(502, body.message || `Paystack request failed (${response.status})`);
    }
    return body.data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(504, 'Paystack request timed out');
    }
    throw new ApiError(502, `Paystack connection failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
  } finally {
    clearTimeout(timer);
  }
}

export async function initializeCheckout(
  user: { id: number; email: string },
  input: CheckoutInput,
): Promise<{ authorizationUrl: string; accessCode: string; reference: string; planSlug: PlanSlug }> {
  const planRows = await query<Row>('SELECT * FROM subscription_plans WHERE slug = ? AND is_active = 1 LIMIT 1', [
    input.planSlug,
  ]);
  const plan = planRows[0];
  if (!plan) throw ApiError.notFound('Subscription plan not found');

  const amount = resolvePlanPriceKobo(input.planSlug, Number(plan.price_kobo));
  const planCode = resolvePlanCode(
    input.planSlug,
    plan.paystack_plan_code ? String(plan.paystack_plan_code) : null,
  );
  const callbackUrl = input.callbackUrl || `${env.clientUrl}/billing?verify=1`;

  const payload: Record<string, unknown> = {
    email: user.email,
    amount,
    currency: env.paystack.currency || 'NGN',
    callback_url: callbackUrl,
    metadata: {
      userId: user.id,
      planSlug: input.planSlug,
    },
  };
  if (planCode) {
    payload.plan = planCode;
  }

  const data = await paystackFetch<{
    authorization_url: string;
    access_code: string;
    reference: string;
  }>('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  await execute(
    `INSERT INTO user_subscriptions (user_id, plan_slug, status, last_reference)
     VALUES (?, 'free', 'active', ?)
     ON DUPLICATE KEY UPDATE last_reference = VALUES(last_reference)`,
    [user.id, data.reference],
  );

  return {
    authorizationUrl: data.authorization_url,
    accessCode: data.access_code,
    reference: data.reference,
    planSlug: input.planSlug,
  };
}

async function activatePaidPlan(params: {
  userId: number;
  planSlug: 'pro' | 'premium';
  reference?: string;
  customerCode?: string | null;
  subscriptionCode?: string | null;
  emailToken?: string | null;
  source: 'verify' | 'webhook';
}): Promise<void> {
  await execute(
    `INSERT INTO user_subscriptions
       (user_id, plan_slug, status, paystack_customer_code, paystack_subscription_code, paystack_email_token, last_reference, current_period_start, current_period_end, cancelled_at)
     VALUES (?, ?, 'active', ?, ?, ?, ?, UTC_TIMESTAMP(), DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY), NULL)
     ON DUPLICATE KEY UPDATE
       plan_slug = VALUES(plan_slug),
       status = 'active',
       paystack_customer_code = COALESCE(VALUES(paystack_customer_code), paystack_customer_code),
       paystack_subscription_code = COALESCE(VALUES(paystack_subscription_code), paystack_subscription_code),
       paystack_email_token = COALESCE(VALUES(paystack_email_token), paystack_email_token),
       last_reference = COALESCE(VALUES(last_reference), last_reference),
       current_period_start = UTC_TIMESTAMP(),
       current_period_end = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY),
       cancelled_at = NULL`,
    [
      params.userId,
      params.planSlug,
      params.customerCode ?? null,
      params.subscriptionCode ?? null,
      params.emailToken ?? null,
      params.reference ?? null,
    ],
  );
  // Both the client verify call and the Paystack webhook land here and carry the user id
  // explicitly, because the webhook runs outside any authenticated request context.
  posthog?.capture({
    distinctId: String(params.userId),
    event: 'subscription_activated',
    properties: { plan_slug: params.planSlug, source: params.source, reference: params.reference ?? null },
  });
  posthogLogger?.info('subscription activated', {
    plan_slug: params.planSlug,
    source: params.source,
    posthogDistinctId: String(params.userId),
  });
}

export async function verifyCheckout(userId: number, reference: string): Promise<UserSubscriptionView> {
  const data = await paystackFetch<{
    status: string;
    amount: number;
    reference: string;
    customer?: { customer_code?: string };
    metadata?: { userId?: number | string; planSlug?: string };
  }>(`/transaction/verify/${encodeURIComponent(reference)}`, { method: 'GET' });

  if (data.status !== 'success') {
    throw ApiError.badRequest(`Payment is not completed (status: ${data.status})`);
  }

  const metaUserId = Number(data.metadata?.userId);
  const metaPlan = data.metadata?.planSlug;
  if (metaUserId !== userId || (metaPlan !== 'pro' && metaPlan !== 'premium')) {
    throw ApiError.badRequest('Payment metadata does not match this account or plan');
  }

  const plans = await listPlans();
  const plan = plans.find((p) => p.slug === metaPlan);
  if (!plan || data.amount < plan.priceKobo) {
    throw ApiError.badRequest('Paid amount does not match the selected plan price');
  }

  await activatePaidPlan({
    userId,
    planSlug: metaPlan,
    reference: data.reference,
    customerCode: data.customer?.customer_code ?? null,
    source: 'verify',
  });

  return getUserSubscription(userId);
}

export async function cancelSubscription(userId: number): Promise<UserSubscriptionView> {
  const rows = await query<Row>('SELECT * FROM user_subscriptions WHERE user_id = ? LIMIT 1', [userId]);
  const current = rows[0];

  if (
    current?.paystack_subscription_code &&
    current?.paystack_email_token &&
    env.paystack.secretKey
  ) {
    try {
      await paystackFetch('/subscription/disable', {
        method: 'POST',
        body: JSON.stringify({
          code: String(current.paystack_subscription_code),
          token: String(current.paystack_email_token),
        }),
      });
    } catch {
      // Always honor local downgrade to Free even if Paystack subscription token already expired.
    }
  }

  await execute(
    `INSERT INTO user_subscriptions (user_id, plan_slug, status, cancelled_at)
     VALUES (?, 'free', 'cancelled', UTC_TIMESTAMP())
     ON DUPLICATE KEY UPDATE
       plan_slug = 'free',
       status = 'cancelled',
       cancelled_at = UTC_TIMESTAMP()`,
    [userId],
  );

  return getUserSubscription(userId);
}

export function verifyPaystackSignature(rawBody: Buffer, signature: string | undefined): boolean {
  const secret = env.paystack.webhookSecret || env.paystack.secretKey;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function handlePaystackWebhook(rawBody: Buffer, signature: string | undefined): Promise<{ handled: boolean; event: string }> {
  if (!verifyPaystackSignature(rawBody, signature)) {
    throw ApiError.unauthorized('Invalid Paystack webhook signature');
  }

  let payload: {
    event?: string;
    data?: {
      reference?: string;
      status?: string;
      subscription_code?: string;
      email_token?: string;
      customer?: { customer_code?: string; email?: string };
      metadata?: { userId?: number | string; planSlug?: string };
    };
  };
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    throw ApiError.badRequest('Invalid webhook JSON');
  }

  const event = String(payload.event ?? 'unknown');
  const data = payload.data ?? {};

  if (event === 'charge.success') {
    const userId = Number(data.metadata?.userId);
    const planSlug = data.metadata?.planSlug;
    if (Number.isInteger(userId) && userId > 0 && (planSlug === 'pro' || planSlug === 'premium')) {
      await activatePaidPlan({
        userId,
        planSlug,
        reference: data.reference,
        customerCode: data.customer?.customer_code ?? null,
        source: 'webhook',
      });
    }
  } else if (event === 'subscription.create') {
    const customerCode = data.customer?.customer_code;
    if (customerCode && data.subscription_code) {
      await execute(
        `UPDATE user_subscriptions
         SET paystack_subscription_code = ?, paystack_email_token = COALESCE(?, paystack_email_token)
         WHERE paystack_customer_code = ?`,
        [data.subscription_code, data.email_token ?? null, customerCode],
      );
    }
  } else if (
    event === 'subscription.disable' ||
    event === 'subscription.not_renew' ||
    event === 'invoice.payment_failed'
  ) {
    const subCode = data.subscription_code;
    const customerCode = data.customer?.customer_code;
    if (subCode) {
      await execute(
        "UPDATE user_subscriptions SET plan_slug = 'free', status = 'cancelled', cancelled_at = UTC_TIMESTAMP() WHERE paystack_subscription_code = ?",
        [subCode],
      );
    } else if (customerCode) {
      await execute(
        "UPDATE user_subscriptions SET plan_slug = 'free', status = 'cancelled', cancelled_at = UTC_TIMESTAMP() WHERE paystack_customer_code = ?",
        [customerCode],
      );
    }
  }

  return { handled: true, event };
}
