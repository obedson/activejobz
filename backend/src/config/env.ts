import dotenv from 'dotenv';

dotenv.config();

function read(key: string, fallback?: string): string {
  const value = process.env[key];
  if (value === undefined || value === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function readInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function readBool(key: string, fallback: boolean): boolean {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  return raw.toLowerCase() === 'true' || raw === '1';
}

const nodeEnv = read('NODE_ENV', 'development');
const isProduction = nodeEnv === 'production';

const rawJwtSecret = process.env.JWT_SECRET ?? '';
if (isProduction && (!rawJwtSecret || rawJwtSecret === 'dev-secret-change-me' || rawJwtSecret.length < 32)) {
  throw new Error('JWT_SECRET must be set to a strong secret (>= 32 chars) in production.');
}

const clientUrlRaw = read('CLIENT_URL', 'http://localhost:5173');
const clientOrigins = clientUrlRaw
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const storageDriver = read('STORAGE_DRIVER', 'local');
if (storageDriver !== 'local' && storageDriver !== 'supabase' && storageDriver !== 'r2') {
  throw new Error(`STORAGE_DRIVER must be "local", "supabase" or "r2", received "${storageDriver}"`);
}
const supabaseUrl = read('SUPABASE_URL', '');
const supabaseServiceRoleKey = read('SUPABASE_SERVICE_ROLE_KEY', '');
if (storageDriver === 'supabase' && (!supabaseUrl || !supabaseServiceRoleKey)) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required when STORAGE_DRIVER=supabase');
}
const r2AccountId = read('R2_ACCOUNT_ID', '');
const r2AccessKeyId = read('R2_ACCESS_KEY_ID', '');
const r2SecretAccessKey = read('R2_SECRET_ACCESS_KEY', '');
const r2Bucket = read('R2_BUCKET', '');
if (storageDriver === 'r2' && (!r2AccountId || !r2AccessKeyId || !r2SecretAccessKey || !r2Bucket)) {
  throw new Error(
    'R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET are required when STORAGE_DRIVER=r2',
  );
}

export const env = {
  port: readInt('PORT', 5000),
  nodeEnv,
  isProduction,
  clientUrl: clientOrigins[0] ?? 'http://localhost:5173',
  clientOrigins,

  db: {
    host: read('DB_HOST', 'localhost'),
    port: readInt('DB_PORT', 3306),
    user: read('DB_USER', 'root'),
    password: read('DB_PASSWORD', ''),
    database: read('DB_NAME', 'activejobz'),
    connectionLimit: readInt('DB_CONNECTION_LIMIT', 10),
  },

  jwt: {
    secret: rawJwtSecret || 'dev-secret-change-me',
    expiresIn: read('JWT_EXPIRES_IN', '7d'),
  },

  google: {
    clientId: read('GOOGLE_CLIENT_ID', ''),
    clientSecret: read('GOOGLE_CLIENT_SECRET', ''),
    redirectUri: read('GOOGLE_REDIRECT_URI', ''),
    pendingTokenTtl: read('GOOGLE_PENDING_TOKEN_TTL', '10m'),
  },

  passwordReset: {
    ttlMinutes: Math.max(5, readInt('PASSWORD_RESET_TTL_MINUTES', 30)),
  },

  email: {
    provider: read('EMAIL_PROVIDER', 'resend') as 'resend' | 'smtp',
    resendApiKey: read('RESEND_API_KEY', ''),
    from: read('EMAIL_FROM', 'Active Jobz <noreply@activejobz.com>'),
    smtp: {
      host: read('SMTP_HOST', ''),
      port: readInt('SMTP_PORT', 587),
      user: read('SMTP_USERNAME', ''),
      password: read('SMTP_PASSWORD', ''),
      fromAddress: read('SMTP_FROM_ADDRESS', ''),
    },
  },

  bcryptRounds: readInt('BCRYPT_ROUNDS', 12),

  upload: {
    dir: read('UPLOAD_DIR', 'uploads'),
    maxMb: readInt('MAX_UPLOAD_MB', 10),
  },

  storage: {
    driver: storageDriver,
    url: supabaseUrl,
    serviceRoleKey: supabaseServiceRoleKey,
    bucket: read('SUPABASE_STORAGE_BUCKET', 'documents'),
    r2: {
      accountId: r2AccountId,
      accessKeyId: r2AccessKeyId,
      secretAccessKey: r2SecretAccessKey,
      bucket: r2Bucket,
      endpoint: read('R2_ENDPOINT', ''),
      region: read('R2_REGION', 'auto'),
    },
  },

  llm: {
    provider: read('LLM_PROVIDER', 'longcat') as 'longcat' | 'gemini' | 'openai',
    baseUrl: read('LLM_BASE_URL', ''),
    apiKey: read('LLM_API_KEY', ''),
    model: read('LLM_MODEL', ''),
    geminiApiKey: read('GEMINI_API_KEY', ''),
    openaiApiKey: read('OPENAI_API_KEY', ''),
  },

  paystack: {
    secretKey: read('PAYSTACK_SECRET_KEY', ''),
    webhookSecret: read('PAYSTACK_WEBHOOK_SECRET', ''),
    currency: read('PAYSTACK_CURRENCY', 'NGN'),
    proAmountKobo: readInt('PAYSTACK_PRO_AMOUNT_KOBO', 500000),
    premiumAmountKobo: readInt('PAYSTACK_PREMIUM_AMOUNT_KOBO', 1500000),
    proPlanCode: read('PAYSTACK_PRO_PLAN_CODE', ''),
    premiumPlanCode: read('PAYSTACK_PREMIUM_PLAN_CODE', ''),
  },

  treg: {
    token: read('TREG_TOKEN', ''),
    baseUrl: read('TREG_BASE_URL', 'https://treg.to').replace(/\/+$/, ''),
    routeMaxCostUsd: read('TREG_ROUTE_MAX_COST_USD', '0.02'),
    userDailyCapMicro: readInt('TREG_USER_DAILY_CAP_MICRO', 5000),
    globalDailyCapMicro: readInt('TREG_GLOBAL_DAILY_CAP_MICRO', 100000),
    cacheTtlHours: readInt('TREG_CACHE_TTL_HOURS', 12),
    killSwitch: readBool('TREG_KILL_SWITCH', false),
  },

  posthog: {
    token: read('POSTHOG_PROJECT_TOKEN', ''),
    host: read('POSTHOG_HOST', ''),
  },

  cronSecret: read('CRON_SECRET', ''),
};

export type AppEnv = typeof env;